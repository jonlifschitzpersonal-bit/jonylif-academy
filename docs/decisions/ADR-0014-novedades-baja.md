# ADR-0014 — Novedades: confirmación propia, baja y trazabilidad (DEV-12)

- **Estado:** Implementada, en revisión (DEV-12)
- **Fecha:** 2026-12-15
- **Contexto:**
  - S05_P03 §4 (`marketing_preferences`, `consent_events`), §5 (propósitos), §8 (DEV-12) y matriz BE-16/BE-17;
  - `specs/flow-contracts.md` (MarketingPreference, «POST cambio preferencia», criterio 10);
  - `specs/component-contracts.md` (Checkbox: nunca premarcado).
- **Aprobación del plan:** el propietario aprobó el 2026-12-15 las cuatro recomendaciones (§2, §3, §5 y §6).
- **Reemplaza en parte a:** ADR-0011 §7 (la casilla marcada ya no es solo evidencia: abre un pedido con confirmación propia). El resto de ADR-0011 sigue vigente.

## Decisiones

1. **Tres propósitos separados también en datos.** El pedido de novedades vive en su propia intención `marketing` (una por contacto, ya prevista en ADR-0010), con su verificación, su correo (`marketing_confirmation`) y su preferencia. Confirmar curso o guía nunca cambia la preferencia; la baja nunca cambia curso, guía, accesos ni datos del contacto.
2. **El correo de novedades sale cuando la dirección está probada** (recomendación aprobada).
   - Primer formulario con la casilla: queda el pedido (`requested`) y la preferencia `pending`, pero no sale ningún correo de novedades. Sale recién cuando la persona confirma su correo del curso o de la guía, en la misma transacción de esa confirmación.
   - Si la dirección ya estaba probada (otro propósito confirmado antes), sale enseguida.
   - Resultado: un correo por vez y sin gastar cupo de envío en direcciones sin verificar.
   - Para el mismo pedido no se manda un segundo correo (confirmar otra vez la guía no lo reenvía).
3. **Interruptor `MARKETING_ENABLED`, apagado por defecto** (recomendación aprobada).
   - Apagado: la casilla no aparece; si llega marcada igual (página vieja o pedido armado), el servidor la trata como sin marcar y no registra nada; `/confirmar?p=novedades` da 404 y la API 503; el procesador del outbox cancela los correos de novedades pendientes (`gate_closed`).
   - La baja **no** depende de este interruptor ni de la captación: solo de la base de datos. Quien recibió un enlace de baja tiene que poder usarlo siempre.
4. **Estados de la preferencia.**

   | Desde | Evento | Hacia |
   |---|---|---|
   | (sin fila) / `not_granted` | casilla marcada | `pending` |
   | `pending` | confirmación con su enlace | `opted_in` |
   | cualquiera | baja | `opted_out` |
   | `opted_out` | casilla marcada otra vez | **sigue `opted_out`**, con pedido pendiente y correo nuevo |
   | `opted_out` con pedido posterior | confirmación del enlace nuevo | `opted_in` |

   - La baja prevalece: un pedido posterior no la borra hasta que la persona confirme otra vez. Si lo pidió un tercero o lo ignora, sigue de baja.
   - Casilla sin marcar: no registra nada ni revoca un alta (ADR-0011).
   - La recuperación de enlaces no toca novedades (ADR-0012 §6).
5. **Enlace de baja** (recomendación aprobada: vigencia de un año).
   - Credencial opaca de 32 bytes por correo de novedades, guardada solo como SHA-256 en `academy.unsubscribe_credentials` (migración 0002), ligada al contacto y a la finalidad `marketing`.
   - Se acuña junto con el correo (cifrada en el outbox con el token de verificación), así los reintentos del envío llevan el mismo contenido.
   - Reutilizable mientras esté vigente: `UNSUBSCRIBE_TTL_DAYS`, 365 por defecto, máximo 730.
   - Formato `/novedades/baja#<credencial>`: va en el fragmento, como en ADR-0012 §1. Abrir la página no cambia nada; la baja la hace el botón «Darme de baja» con `POST /api/preferences {token, action: "unsubscribe"}` (origen propio, JSON estricto, límite por origen `PREFERENCES_LIMIT_PER_ORIGIN_10MIN` = 30).
   - Respuesta: 200 `unsubscribed`, siempre igual haya estado o no suscrita la persona; 410 `link_invalid` si la credencial no existe o venció.
   - Idempotente: una segunda baja no escribe nada.
   - La baja, en una transacción: revoca los enlaces de novedades vigentes, cancela su correo pendiente (`unsubscribed`), revoca la intención `marketing` y deja la preferencia en `opted_out` con un evento `withdrawn` / `unsubscribe_link`.
   - El correo de confirmación de novedades ya trae su enlace de baja; los correos de campañas (S06) lo traerán igual.
6. **Enlace de novedades vencido: sin «pedir otro» propio** (recomendación aprobada). La pantalla de enlace no válido explica que se vuelve a pedir marcando la casilla en un formulario. No hay botón de recuperación para novedades.
7. **Trazabilidad.** Cada paso queda en `consent_events` (append-only, ADR-0010): `requested` (`web_form`), `confirmed` (`email_link`, con la versión del aviso del último pedido) y `withdrawn` (`unsubscribe_link`, con la versión vigente). La preferencia apunta al evento que la justifica. Sin IP ni datos del formulario.
8. **Carreras y orden de bloqueos.** Todas las operaciones bloquean en el mismo orden: intención de curso/guía → intención de novedades → verificación → preferencia.
   - La confirmación ahora bloquea primero la intención y después la verificación. Antes era al revés y podía interbloquearse con un «pedir otro enlace» simultáneo; se corrige aquí.
   - Una confirmación y una baja simultáneas terminan siempre de baja: o se confirmó antes y la baja la revierte, o la baja revocó el enlace y la confirmación no vale.
   - Por las dudas, un enlace emitido antes de la última baja no confirma aunque no estuviera revocado.
9. **Pantallas.** El prototipo no tiene vista de baja ni de confirmación de novedades. Siguen el patrón de `/confirmar` (VerificationPanel): estado, título editorial, botón explícito, aviso de que abrir el enlace no hace nada, errores anunciados con foco, sin recursos de terceros, `no-referrer`, `no-store` y `noindex`. Textos en BORRADOR hasta el gate Legal.

## Fuera de alcance (pendiente del propietario o de S06)

- Centro de preferencias completo (ver el estado, suscribirse desde una pantalla).
- Baja con un clic para clientes de correo (`List-Unsubscribe` / `List-Unsubscribe-Post`, RFC 8058): se diseña en S06 con los requisitos del proveedor. El `POST /api/preferences` queda listo para extenderse; no se confunde con un GET.
- Política de retención y anonimización de eventos y contactos.
- Canal de soporte para quien quiera darse de baja sin tener el enlace, y para pedidos de acceso, rectificación o borrado.
- Textos definitivos del correo, la casilla y las pantallas (gate Legal).

## Consecuencias

- Con `MARKETING_ENABLED=false` (por defecto) el sitio se ve igual que con DEV-11 salvo que la casilla de novedades ya no aparece.
- Cada pedido de novedades consume, como máximo, un envío por pedido explícito (más los de «pedir otro» de curso o guía, que no reenvían novedades). Cuenta en el tope propio (80/día, 2.500/mes).
- La tabla nueva sigue las reglas de ADR-0010: sin acceso de `anon`/`authenticated`/`PUBLIC`, RLS activa y el rol de aplicación solo puede crear y leer.
