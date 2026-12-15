# ADR-0012 — Verificación por correo, recuperación y outbox (DEV-10)

- **Estado:** Aprobada (PR #9). Reemplazada en parte por [ADR-0013](ADR-0013-entrega-r00.md) (§10: resultado del roadmap)
- **Fecha:** 2026-12-15
- **Contexto:** S05_P03 §6 y §10 (BE-06 a BE-12), S05_P01 V3 §9, `specs/flow-contracts.md`, `specs/component-contracts.md` (VerificationPanel) y las vistas `verificar-*`, `resultado-curso` y `recuperar-*` de `views.json`. Plan aprobado por el propietario el 2026-12-15 con las cuatro recomendaciones: token en el fragmento, valores iniciales, cancelar el envío vencido y adaptador Resend sin SDK y apagado.
- **Reemplaza en parte a:** ADR-0011, decisiones 1 (guarda de staging/producción), 5 (alta repetida sin efecto) y 10 (sin «solicitar otro enlace»).

## Decisiones

1. **Enlace `/confirmar?p=<curso|roadmap>#<token>`.**
   - El token (32 bytes de CSPRNG, base64url) va en el **fragmento**, que el navegador no manda al servidor. Así no queda en los logs del proxy (nginx de HestiaCP, cloudflared), del servidor ni del proveedor, ni viaja como Referer. Un escáner o un prefetch que hagan GET no pueden hacer nada.
   - La página lee el fragmento al montar y lo borra de la barra con `history.replaceState`. El token queda solo en la memoria de la pantalla.
   - Confirma únicamente el botón «Confirmar mi correo» (`POST /api/confirm`), con el origen validado (CSRF) y JSON estricto.
   - Alternativa descartada: query más canje por cookie HttpOnly. El token igual pasaría por los logs del proxy y habría que borrarlo ahí.
   - Costo aceptado: confirmar requiere JavaScript, como el formulario de DEV-09.
   - `/confirmar` responde con `Referrer-Policy: no-referrer`, `Cache-Control: no-store` y `noindex`, sin recursos de terceros. Si el propósito es desconocido o la captación está cerrada, da 404.
2. **Almacenamiento.**
   - La base guarda solo el SHA-256 del token. Con 256 bits de entropía no hace falta HMAC.
   - El correo pendiente guarda el token cifrado con AES-256-GCM, con `OUTBOX_ENCRYPTION_KEY` (fuera de la base). Los datos asociados son la `event_key` de la fila, así que copiar el payload a otra fila hace fallar el descifrado.
   - El destinatario no se copia al outbox: se lee del contacto al enviar.
   - En estado terminal se borra el payload. Lo garantiza un CHECK de ADR-0010.
3. **Emisión en la misma transacción** (`src/server/verification/issue.ts`). La secuencia es: revocar el enlace vigente → cancelar su correo pendiente → nueva verificación (`expires_at` según el reloj de la base) → correo en el outbox. Esto ocurre dentro del alta y dentro de la recuperación; si algo falla, no queda nada a medias. El índice único parcial de ADR-0010 garantiza un solo enlace vigente por intención.
4. **Alta repetida y recuperación usan la misma regla** (`requestNewLink`):
   - Curso confirmado: no hace nada.
   - Roadmap confirmado: emite un enlace nuevo, porque prueba otra vez la posesión del correo (DEV-11 renueva el acceso con él).
   - Si el último enlace tiene menos de `RESEND_COOLDOWN_SECONDS`, no se rota.
   - La intención se bloquea con `FOR UPDATE` para serializar pedidos simultáneos.
   - Cambia ADR-0011 §5: antes, un alta repetida no tenía efecto y dejaba a la persona sin enlace.
5. **Confirmación** (`src/server/verification/confirm.ts`). Es una transacción con `FOR UPDATE` sobre la verificación y la intención. Exige:
   - token existente;
   - propósito igual al de la pantalla;
   - token sin usar ni revocar;
   - token no vencido;
   - intención pendiente (o roadmap ya confirmado).

   Resultados:
   - Si todo se cumple, consume el token una sola vez. Con la intención pendiente, la pasa a `confirmed` y registra un `consent_event` `confirmed`/`email_link`. No toca marketing.
   - Cualquier otro caso responde 410 `link_invalid`, sin decir cuál fue el motivo.
   - Si llegan confirmaciones simultáneas, la segunda espera el bloqueo y ve el token usado.
   - El límite por origen (`CONFIRM_LIMIT_PER_ORIGIN_10MIN`, solo con proxy de confianza) se conserva aunque el token sea inválido.
6. **Recuperación** (`POST /api/intents/resend`, `src/server/intents/resend.ts`):
   - Recibe solo propósito y correo, con `Idempotency-Key`.
   - Siempre responde 202 neutral: no crea contactos ni intenciones y no cambia consentimiento ni preferencias.
   - Los límites se aplican también a correos inexistentes: 10 cada 10 min por origen, 5 por hora por correo y propósito, 20 por día en total.
7. **Procesador del outbox** (`src/server/outbox/worker.ts`, `npm run outbox:work`).
   - **Cuándo corre:** nunca dentro de una petición web. En local se ejecuta a mano; en staging, con un timer dedicado (DEV-15, con aprobación).
   - **Reserva:** `FOR UPDATE SKIP LOCKED` con un lease de 120 s, que se recupera si el procesador se cae. Un procesador solo cierra el mensaje si sigue siendo dueño del lease.
   - **Antes de enviar:** el enlace debe estar sin usar ni revocar, le tienen que quedar al menos 2 minutos y la intención tiene que estar pendiente (o ser un roadmap confirmado). Si no, el mensaje se **cancela** y no se reemite solo: la persona usa «Solicitar otro enlace».
   - **Tope propio:** 80 por día y 2.500 por mes, en ventanas UTC como la cuota de Resend Free. El cupo se reserva antes de llamar al proveedor; al llegar al tope, el mensaje se reprograma para la próxima ventana y no se da por fallido.
   - **Reintentos:** timeout, 5xx y 429 de frecuencia se reintentan con backoff exponencial (30 s · 2^n, tope 15 min, jitter ±20 %), respetando `Retry-After`. La cuota del proveedor espera al menos 1 h. Siempre se usa la **misma** clave de envío (`verify:<id>`). Al quinto intento, el mensaje pasa a fallido.
   - **Correspondencia con los estados de P03:**

     | Estado en P03 | Estado en la tabla |
     |---|---|
     | queued | `pending` con 0 intentos |
     | retry_scheduled | `pending` con intentos |
     | provider_accepted | `sent` |
     | dead_letter | `failed` |
     | (no corresponde enviarlo) | `cancelled` |

     `sent` significa que el proveedor aceptó el mensaje, no que llegó al buzón.
   - **Registro:** el error guardado es un código corto, sin datos. El script imprime solo contadores.
8. **Adaptadores de correo** (`src/server/email/`).
   - **Fake (por defecto):** simula aceptado, reintento, timeout, cuota y rechazo.
     - Solo en local o CI, y con `FAKE_EMAIL_DIR`, deja cada mensaje como JSON para inspeccionarlo. La configuración rechaza esa carpeta en otros entornos o con Resend.
   - **Resend:**
     - Un `fetch` a `POST /emails` con `Idempotency-Key`, sin SDK ni dependencias nuevas.
     - **Desactivado:** solo se usa con `EMAIL_MODE=resend`, que exige credencial, remitente y aprobación (gate Captación).
     - Probado solo con `fetch` simulado.
     - Tratamiento de las respuestas:
       - 429 por cuota diaria o mensual: cuota.
       - 429 por frecuencia y 5xx: reintento.
       - Otros 4xx: rechazo definitivo.
     - Nunca guarda el mensaje del proveedor.
   - **Remitente:** `EMAIL_FROM` se valida (sin saltos de línea).
9. **Plantillas** (`src/server/email/templates.ts`). BORRADOR hasta el gate Legal/Captación.
   - Asuntos de P03: «Confirma tu registro en la lista de espera» y «Confirma tu correo para obtener la guía».
   - Una finalidad por mensaje, en texto y HTML.
   - Cada correo explica el motivo, el vencimiento (30 min, un solo uso), cómo pedir otro enlace, qué hacer si no lo solicitaste y a qué no te suscribe, con enlace a `/ayuda`.
   - Sin imágenes, píxeles, seguimiento ni venta. Colores de marca en línea y fuentes del sistema.
10. **Interfaz.**
    - **`ConfirmView`:** estados confirmar, confirmando, confirmado, no válido, error, sin conexión, límite y no disponible. El foco va al H1 o a la alerta.
    - **Resultado por propósito:**
      - Curso: «Ya estás en la lista de espera.», paso 3.
      - Roadmap: «Confirmamos tu correo.». La guía figura como no disponible y el paso queda en Verificación hasta DEV-11.
      - El resultado se muestra en `/confirmar`, no en la ruta de la vista `resultado-curso`. Así se evita pasar estado por la URL. Los destinos de los botones son fijos.
    - **`RecoveryForm`:** estado `?recuperar=1` de la lista de espera y del roadmap, con textos de S04 P04 §7.
    - **«Revisa tu correo»:** agrega «Solicitar otro enlace», que usa el correo en memoria.
    - **Formulario:** enlaza a la recuperación.
    - **Ayuda:** la pregunta «¿Qué hago si mi enlace vence…?» aparece solo con la lista de espera abierta. Por eso `/ayuda` pasa a renderizarse en cada petición.
11. **Configuración.**
    - Se quita la guarda de ADR-0011 que rechazaba `CAPTURE_ENABLED` en staging y producción.
    - Activar la captación exige ahora `OUTBOX_ENCRYPTION_KEY` (32 bytes).
    - Producción sigue sin admitir correo fake con captación.
    - Variables nuevas: `VERIFICATION_TTL_MINUTES`, `RESEND_*`, `CONFIRM_LIMIT_PER_ORIGIN_10MIN`, `EMAIL_SEND_LIMIT_*` y `FAKE_EMAIL_DIR`.

## Consecuencias

- Sin migraciones nuevas: el esquema de ADR-0010 alcanzaba (outbox, verificaciones, contadores).
- Sin dependencias nuevas.
- El proyecto E2E `capture` ejecuta el script real del procesador con el correo fake.
- **Riesgo aceptado:** un tercero que conozca un correo pendiente puede rotar su enlace (con el alta o con la recuperación). Queda acotado por la espera mínima y por 5 por hora; el enlace nuevo llega igual a la persona. Se revisa en el gate Captación.
- **Pendientes del propietario antes de datos reales:**
  - Aprobar los textos de los correos.
  - Remitente y dominio verificados (SPF, DKIM y DMARC).
  - Cuota vigente de Resend.
  - Política de conservación de verificaciones, outbox y eventos.
  - Ejecución programada del procesador en staging.
