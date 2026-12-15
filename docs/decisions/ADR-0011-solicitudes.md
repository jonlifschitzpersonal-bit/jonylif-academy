# ADR-0011 — Solicitudes: API, idempotencia, límites y formularios (DEV-09)

- **Estado:** Aprobada (DEV-09, PR #8 mergeado). Decisiones 1 (guarda de staging/producción), 5 (alta repetida sin efecto) y 10 (sin «solicitar otro enlace») reemplazadas en parte por [ADR-0012](ADR-0012-verificacion-correo.md).
- **Fecha:** 2026-12-15
- **Nota (DEV-12):** §7 reemplazado en parte por [ADR-0014](ADR-0014-novedades-baja.md): la casilla marcada abre un pedido con confirmación propia.
- **Contexto:** S05_P03 §5 y §8, S05_P01 V3 §9, `specs/flow-contracts.md`, `specs/component-contracts.md` y las vistas `registro-curso` y `registro-roadmap` de `views.json`. Plan aprobado por el propietario el 2026-12-15, con tres decisiones: casilla de novedades = solo evidencia, sin campo nombre, y los límites iniciales de §4.

## Decisiones

1. **Alcance.**
   - Entra `POST /api/intents` (alta de lista de espera y de roadmap) con sus formularios y estados.
   - Pasan a DEV-10: la verificación por correo, el outbox, `POST /api/intents/resend` y la pantalla de recuperación, porque necesitan emitir tokens.
   - Pasan a DEV-12: la preferencia y la confirmación de novedades.
   - Mientras falte DEV-10, una alta no puede llegar a la persona. Por eso la configuración **rechaza `CAPTURE_ENABLED=true` en `APP_ENV` staging o producción**. Se quita al implementar DEV-10.
2. **Una sola transacción por alta** (`src/server/intents/create.ts`), en este orden: idempotencia → límites → contacto → intención → evidencia de consentimiento → resultado. Si se supera un límite, se revierte todo: no queda alta, contador ni clave. DEV-10 agrega la verificación y el outbox dentro de la misma transacción.
3. **Idempotencia.**
   - La clave la genera el navegador (UUID) y viaja en la cabecera `Idempotency-Key`. Se guarda como HMAC.
   - La huella del contenido (propósito, clave de email, casilla, versión del aviso) también es HMAC, con `RATE_LIMIT_SECRET`, para que no se pueda revertir por diccionario.
   - Misma clave y mismo contenido devuelve el mismo 202 sin escribir nada. Misma clave con otro contenido → 409.
   - Las claves vencen a las 24 h. El formulario reutiliza la clave al reintentar el mismo contenido y genera otra si cambia el contenido.
   - La clave no autentica ni da derechos.
4. **Límites de frecuencia** (propuesta aprobada; configurables por entorno; se revisan en el gate Captación):
   - 10 altas cada 10 minutos por origen.
   - 5 por hora por correo y propósito.
   - 60 por día en total.

   Funcionamiento:
   - Contador atómico en `academy.rate_limits` con ventanas fijas, bloqueado siempre en el mismo orden (global primero). Cubeta = HMAC: la IP y el correo no se guardan en claro.
   - Una solicitud rechazada no suma al contador.
   - La IP sale solo de la cabecera que fija el proxy de confianza (`TRUSTED_IP_HEADER`, se define en DEV-15). Nunca sale de `X-Forwarded-For` enviado por el cliente. En local no hay límite por origen.
   - Las filas vencidas se limpian de forma acotada después de cada alta.
5. **Neutralidad.**
   - Siempre 202 `accepted_pending`, sea el correo nuevo o repetido, o la intención ya confirmada. Una intención existente no cambia.
   - El email guardado no se reescribe por cambios de mayúsculas.
   - Los errores (400/403/413/415/422/429/503) no contienen SQL, stack, correo ni detalles internos.
   - Los registros técnicos llevan solo un evento y el SQLSTATE.
6. **Entrada estricta.**
   - Solo POST (el resto de métodos responde 405) y sin CORS.
   - `Origin` obligatorio e igual a `APP_ORIGIN`; `Content-Type: application/json`.
   - Cuerpo de 4 KB como máximo, medido en bytes reales (aunque no traiga `Content-Length`), y UTF-8 válido.
   - Esquema estricto: un campo de más, incluido `__proto__`, da 400.
   - La versión del aviso la fija el servidor (`CAPTURE_NOTICE_VERSION`). Si no coincide, responde 422 `notice_outdated` y no registra nada.
7. **Propósitos y novedades.**
   - Curso y roadmap son intenciones independientes.
   - La casilla de novedades marcada solo registra un `consent_event` (`marketing`, `requested`, `web_form`, versión del aviso). No crea ni cambia la preferencia, no crea una intención de marketing y no reactiva una baja.
   - Sin marcar, no se registra ni se revoca nada.
8. **Sin campo nombre** (minimización; decisión del propietario). Solo se pide el correo. La columna `contacts.name` existe pero no se escribe.
9. **Interruptores por propósito**, evaluados en cada petición (API y páginas):
   - Curso: `CAPTURE_ENABLED`.
   - Roadmap: además `ROADMAP_DELIVERY_ENABLED` y R00 publicado.

   Con todo apagado (hoy):
   - `/curso/claude-code/lista-de-espera` responde 404 real.
   - El curso mantiene su bloque informativo y la API responde 503.
   - El CTA del header sigue apagado en código (`site-nav.ts`), como el resto de la navegación: se habilita con el gate Captación.

   `/curso/claude-code` pasa a renderizarse en cada petición porque lee el interruptor. Mientras R00 no esté publicado, `/recursos/roadmap` sigue siendo un 404 estático.
10. **Formulario (`IntentForm`).**
    - Estados: idle, submitting, accepted_pending, validation_error, service_error, offline, rate_limited, unavailable y notice_outdated.
    - Foco: va al campo con error, al aviso de error o al encabezado «Revisa tu correo.».
    - El correo vive solo en memoria. «Corregir dirección» vuelve al formulario conservando el correo.
    - **El botón está deshabilitado hasta hidratar y el formulario es `method="post"`:** un envío nativo antes del JavaScript pondría el correo en la URL.
    - Textos de estado según S05_P03 §5. Hasta DEV-10 no se ofrece «solicitar otro enlace».
    - El enlace al aviso de privacidad aparece solo con el gate Legal aprobado.
11. **Pruebas E2E con backend real:** el proyecto Playwright `capture` levanta PostgreSQL embebido y `next start` con la captación encendida solo para ese proceso (`APP_ENV=ci`, credenciales aleatorias, datos en `test-results/`, que se borran al iniciar la corrida siguiente).

## Consecuencias

- Hay variables nuevas: `RATE_LIMIT_SECRET`, `TRUSTED_IP_HEADER` e `INTENT_LIMIT_*`. Sin secretos en el repo.
- La CI también corre el proyecto `capture` (no necesita red ni secretos). Suma unos 35 s.
- **Pendientes del propietario antes de datos reales:**
  - Política de conservación y borrado (gate Legal/Captación).
  - Valores definitivos de los límites, con la cuota real de Resend.
  - Cabecera del proxy en staging.
