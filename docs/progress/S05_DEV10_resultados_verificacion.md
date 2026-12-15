# Resultado DEV-10: verificación por correo, recuperación, outbox y correo fake

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-10-verificacion`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `6fa983d`, con DEV-09 ya mergeado (PR #8).

El propietario aprobó el plan con cuatro decisiones:
- El token va en el fragmento del enlace y se confirma con un botón.
- Valores iniciales configurables:
  - vencimiento del enlace: 30 min;
  - espera mínima entre enlaces: 60 s;
  - recuperación: 5 por hora por correo, 10 cada 10 min por origen y 20 por día en total;
  - confirmación: 30 cada 10 min por origen;
  - tope de envíos: 80 por día y 2.500 por mes.
- Si el enlace venció antes de enviarse, el correo se cancela.
- El adaptador de Resend se implementa sin SDK y queda apagado.

No hay dependencias ni migraciones nuevas. El esquema de DEV-08 alcanzaba.

## Qué se implementó
El detalle está en ADR-0012.

- **Emisión** (`src/server/verification/issue.ts`). En la misma transacción del alta:
  - un token de 256 bits, del que la base guarda solo el hash;
  - un vencimiento de 30 min según el reloj de la base;
  - un correo en el outbox, con el token cifrado (AES-256-GCM, `OUTBOX_ENCRYPTION_KEY`).

  Antes de emitir, se revoca el enlace anterior y se cancela su correo pendiente. Un alta repetida emite un enlace nuevo si ya pasó la espera mínima. Hasta ahora no hacía nada (cambia ADR-0011 §5).
- **Confirmación:** `GET /confirmar?p=curso#<token>` no tiene efectos.
  - La página saca el token de la barra de direcciones.
  - Confirma solo el botón, con `POST /api/confirm`.
  - El token se consume una vez, en una transacción con bloqueo. Al confirmar, la intención pasa a `confirmed` y se registra un evento `confirmed/email_link`.
  - Errores: 410 neutral (`link_invalid`), 429 y 503.
  - Cabeceras: `no-referrer`, `no-store` y `noindex`.
- **Recuperación:** `POST /api/intents/resend` responde siempre 202 neutral. No crea contactos y aplica límites también a correos que no existen.
  - En la interfaz:
    - pantalla `?recuperar=1` en la lista de espera (y en el roadmap, cuando se abra);
    - botón «Solicitar otro enlace» en «Revisa tu correo»;
    - enlace desde el formulario;
    - pregunta en `/ayuda`, que aparece solo con la lista abierta.
- **Procesador del outbox** (`npm run outbox:work`, `src/server/outbox/worker.ts`). Se corre a mano; en staging lo correrá el timer de DEV-15.
  - **Reserva:** `SKIP LOCKED` con lease de 120 s. Un procesador solo cierra los mensajes cuyo lease sigue siendo suyo.
  - **Antes de enviar:** si el enlace venció, se usó o se reemplazó, el mensaje se cancela.
  - **Tope propio:** días y meses UTC. Al llegar al tope, el mensaje se reprograma y no se da por perdido.
  - **Reintentos:** backoff exponencial con jitter y `Retry-After`, siempre con la misma clave de envío. Al quinto intento, el mensaje pasa a fallido.
  - **Registro:** guarda solo códigos cortos.
- **Correo:**
  - Fake por defecto, con escenarios de error. Solo en local o CI guarda los mensajes en `FAKE_EMAIL_DIR`.
  - Adaptador Resend con `fetch`: apagado y probado solo con `fetch` simulado.
  - Plantillas en español, en texto y HTML. Son un BORRADOR (ver abajo).
- **Configuración:**
  - Se quitó la guarda de DEV-09 que impedía `CAPTURE_ENABLED` en staging y producción.
  - La captación exige ahora `OUTBOX_ENCRYPTION_KEY`.
  - Producción sigue rechazando el correo fake con la captación encendida.
- **Laboratorio:** `/laboratorio/flujos/confirmar` muestra cada estado de la confirmación y de la recuperación sin red.
- **Documentación:**
  - ADR-0012.
  - ADR-0011 pasa a aprobada y queda reemplazada en parte.
  - README (sección DEV-10), `.env.example` y `.gitignore` (`.local-mail/`).

### Correo de la lista de espera (borrador, texto plano)
```
Asunto: Confirma tu registro en la lista de espera

Hola:

Recibimos una solicitud para unirte a la lista de espera de «Claude Code: De Cero a Experto» en jonylif academy.

Para confirmar tu correo, abre este enlace y pulsa «Confirmar mi correo»:
https://<origen>/confirmar?p=curso#<token>

Al confirmar, quedarás en la lista y te avisaremos cuando abra la inscripción.
El enlace vence en 30 minutos y sirve una sola vez. Si vence, puedes pedir otro en https://<origen>/curso/claude-code/lista-de-espera?recuperar=1

La lista de espera no es una compra ni reserva una plaza, y no te suscribe a novedades.
Si no lo solicitaste, ignora este mensaje: no confirmaremos nada sin que lo hagas tú.

Ayuda: https://<origen>/ayuda

jonylif academy
```

## Pruebas

| Comprobación | Resultado |
|---|---|
| `npm run check` completo (lint, typecheck, test, test:db, build, check:artifacts, smoke, test:e2e) | **PASS** (3 min 17 s) |
| Unitarias (vitest) | **PASS** 168/168 (eran 142). Nuevas: tokens, enlace, cifrado, backoff, plantillas, fake, Resend con `fetch` simulado y handlers de confirmación y recuperación |
| Integración SQL (PostgreSQL 17 embebido) | **PASS** 71/71 (42 de antes y 29 nuevas): BE-04 y BE-06 a BE-12, confirmación simultánea, procesador, lease, cuota, cancelaciones y permisos de `academy_app` |
| E2E | **PASS** 151/151 (prod, lab y capture) |
| E2E capture, nuevas | Recorrido completo con el procesador real y el correo fake: solicitud, correo, enlace, botón y confirmado.<br>GET y recarga no consumen el enlace; la URL queda sin token; el POST va sin Referer.<br>Un enlace reutilizado o inventado da «no válido».<br>Cabeceras de `/confirmar` y 404 por propósito.<br>Recuperación con rotación del enlace y respuesta neutral para correos inexistentes.<br>Reenvío en línea sin poner el correo en la URL.<br>Sin desborde y sin violaciones axe en los 6 anchos |
| E2E lab, nuevas | Todos los estados de confirmación (OK, error, sin conexión, límite, no disponible, no válido, sin token).<br>Roadmap sin guía.<br>Recuperación con validación, límite y envío |
| Smoke | **PASS**. Con la configuración por defecto, `/confirmar` y `?recuperar=1` dan 404, y `POST /api/confirm` y `/api/intents/resend` dan 503 no-store |
| `check:artifacts` | **PASS**: no hay material privado en `.next/` ni en `public/` |
| Mutaciones (cada una se revirtió y se verificó con `cmp`) | Las 5 se detectaron:<br>sin control de uso, 3 pruebas fallan;<br>sin control de propósito, 1;<br>sin vencimiento, 1;<br>procesador que envía enlaces vencidos, 1;<br>sin espera mínima, 3 |
| Revisión visual contra el prototipo | Capturas a 390 y 1440 px en `docs/progress/evidence/dev-10/`: confirmar, confirmado, no válido y recuperación |

**Quedó sin ejecutar** (fuera de alcance o requiere aprobación):
- envío real con Resend;
- render en clientes de correo reales (Gmail, Outlook, Apple Mail);
- prueba con el VPS y el proxy reales;
- auditoría manual de accesibilidad con lector de pantalla (DEV-14).

## Defectos y limitaciones
- **Corregidos durante el ticket:**
  - El doble efecto de StrictMode releía el fragmento ya borrado y mostraba «no válido». Se corrigió con una guarda.
  - El handler devolvía 410 a un cuerpo con campos de más. Ahora devuelve 400.
  - Una aserción de las pruebas de laboratorio chocaba con el indicador «Compiling» de `next dev`. Ahora se acota al formulario.
- **Limitación conocida:** confirmar requiere JavaScript, igual que el formulario de DEV-09. Sin JS, la página muestra el estado de lectura y no confirma nada.
- **Riesgo aceptado:** quien conozca un correo pendiente puede rotarle el enlace. Lo acotan la espera mínima y el límite de 5 por hora, y el enlace nuevo igual llega a la persona. Se revisa en el gate Captación.
- **Roadmap:** confirma el correo, pero dice que la guía no está disponible. La entrega con sesión de descarga es DEV-11.

## Decisiones nuevas
- ADR-0012, de la 1 a la 11: formato del enlace, almacenamiento cifrado, emisión transaccional, regla común de alta repetida y recuperación, confirmación, recuperación neutral, procesador, adaptadores, plantillas, interfaz y configuración.
- Se confirma D-S05-06 en su parte del token (30 min). La sesión de 15 min queda para DEV-11.

## Impacto
- **Con la configuración por defecto (captación apagada):** nada cambia para el público. Las rutas nuevas dan 404 o 503.
- **Con la captación encendida en local o CI:** el flujo completo funciona con el correo fake.
- **Staging:** ya no está bloqueado por código. Hacen falta las aprobaciones de abajo, el timer del procesador y la clave del outbox, todo de DEV-15.

## Gates pendientes
- **Legal:** texto de los correos, aviso y conservación de verificaciones, outbox y eventos.
- **Captación:**
  - cuota vigente de Resend;
  - remitente y dominio verificados (SPF, DKIM y DMARC);
  - valores de límites y topes;
  - API key con permiso solo de envío;
  - riesgo de rotación de enlaces.
- **Lanzamiento** y **Visual:** sin cambios respecto de DEV-09.

## Siguiente paso
DEV-11: entrega de R00. Usa la sesión de descarga posterior a la confirmación del roadmap.
