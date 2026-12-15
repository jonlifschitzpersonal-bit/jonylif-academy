# Resultado DEV-12: novedades con confirmación propia, baja y trazabilidad

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-12-preferencias-baja`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `4fd05fb`, con DEV-11 ya mergeado (PR #10). En esta rama DEV-11 pasa a HECHO y ADR-0013 a «Aprobada (PR #10)».

Hasta ahora, la casilla de novedades solo dejaba constancia del pedido: no salía ningún correo y no había forma de darse de baja.

El propietario aprobó el plan con cuatro recomendaciones:
1. el correo de novedades sale cuando la dirección ya está probada (curso o guía confirmados);
2. interruptor `MARKETING_ENABLED`, apagado por defecto, y con él apagado la casilla no aparece;
3. enlace de baja reutilizable, vigente un año;
4. sin «pedir otro enlace» propio para novedades.

## Qué se implementó
El detalle está en ADR-0014.

- **Pedido de novedades** (`src/server/marketing/consent.ts`):
  - la casilla marcada crea la intención `marketing` y deja la preferencia en `pending`, junto con el evento `requested` que ya existía;
  - el correo «Confirma si quieres recibir novedades» sale recién cuando la persona confirma su correo del curso o de la guía, en esa misma transacción (o enseguida, si la dirección ya estaba probada);
  - para el mismo pedido no se reenvía.
- **Confirmación** en `/confirmar?p=novedades`, con el botón «Sí, quiero recibir novedades». Pasa la preferencia a `opted_in` y registra el evento `confirmed` con la versión del aviso del pedido. Confirmar curso o guía nunca suscribe.
- **Baja** (`/novedades/baja#<credencial>` + `POST /api/preferences`):
  - credencial opaca por correo, guardada solo como hash en `academy.unsubscribe_credentials` (migración 0002);
  - abrir la página no hace nada; la baja la hace el botón;
  - idempotente y con la misma respuesta haya estado o no suscrita la persona;
  - prevalece: revoca los enlaces vigentes, cancela el correo pendiente y revoca la intención; un enlace viejo ya no confirma;
  - no toca curso, guía, accesos ni datos del contacto;
  - funciona aunque la captación y las novedades estén apagadas; solo necesita la base.
- **Volver a suscribirse** después de una baja: hay que marcar la casilla otra vez y confirmar el enlace nuevo. Mientras tanto, la baja sigue vigente.
- **Orden de bloqueos único** en alta, recuperación, confirmación y baja: intención → verificación → preferencia. La confirmación de DEV-10 bloqueaba al revés y podía interbloquearse con un «pedir otro enlace» simultáneo; queda corregida.
- **Procesador del outbox:** envía también `marketing_confirmation` con su enlace de baja. Con `MARKETING_ENABLED` apagado, cancela esos correos (`gate_closed`).
- **Pantallas y textos** (BORRADOR hasta el gate Legal): confirmación de novedades, baja (lista, registrada, enlace no válido, error, sin conexión, límite), plantilla de correo, texto del estado pendiente y una pregunta en `/ayuda` («¿Cómo dejo de recibir novedades?», solo con novedades abiertas).
- **Configuración:** `MARKETING_ENABLED` (false), `UNSUBSCRIBE_TTL_DAYS` (365, máximo 730) y `PREFERENCES_LIMIT_PER_ORIGIN_10MIN` (30). `/novedades/baja` lleva `no-referrer`, `no-store` y `noindex`.

### Arreglo de la limpieza de las pruebas de base (en la misma rama)
En Windows, `npm run test:db` a veces terminaba con error al cerrar: la librería de PostgreSQL embebido borra su carpeta temporal al parar y el sistema todavía no la había soltado (EBUSY). Todas las pruebas habían pasado, pero `npm run check` se cortaba. Ahora ese EBUSY se tolera y la carpeta se borra con reintentos; si aun así queda, se avisa sin dar la corrida por fallida. Cualquier otro error al parar sigue haciendo fallar la corrida.

## Pruebas

| Comprobación | Resultado |
|---|---|
| `npm run check` completo (lint, typecheck, test, test:db, build, check:artifacts, smoke, test:e2e) | **PASS** en `f387294` (167 E2E).<br>La corrida final, con el arreglo de enlaces y la aserción nueva, pasó lint, typecheck, unitarias, base, build, artefactos y smoke. Se interrumpió al empezar las E2E porque la PC se quedó sin memoria, no por una falla. Las E2E de ese último cambio las corre el CI del PR |
| Unitarias (vitest) | **PASS** 203/203 (eran 195).<br>Nuevas:<br>- `POST /api/preferences`: 200 neutral, 410, CSRF, esquema estricto, 413, 429, 503 sin base y sin credencial en el registro;<br>- funciona con captación y novedades apagadas;<br>- `/api/confirm` con novedades: 503 si están apagadas y su política solo si están encendidas;<br>- `/api/intents`: casilla ignorada con novedades apagadas;<br>- plantilla de novedades;<br>- configuración nueva;<br>- slug `novedades` |
| Integración SQL (PostgreSQL 17 embebido, rol de aplicación) | **PASS** 94/94 (80 de antes y 14 nuevas).<br>**BE-16:**<br>- el correo sale solo al probar la dirección, aparte, con su baja;<br>- sin casilla o con novedades apagadas no hay correo;<br>- propósitos cruzados inválidos;<br>- la baja prevalece sobre el enlace pendiente y cancela el correo en cola;<br>- con el gate apagado, el procesador cancela.<br>**BE-17:**<br>- la baja no toca curso ni guía, es idempotente (sin eventos duplicados) y la credencial queda solo como hash;<br>- ni la casilla sin marcar ni la recuperación re-suscriben;<br>- un alta explícita posterior funciona;<br>- un enlace de baja viejo sigue sirviendo.<br>**Además:**<br>- credencial inexistente o vencida rechazada, con el límite por origen descontado igual;<br>- 6 carreras confirmación/baja sin interbloqueo y siempre de baja al final;<br>- alta, recuperación y confirmación simultáneas sin interbloqueo;<br>- permisos de la tabla nueva (sin acceso público, RLS, el rol de aplicación no puede cambiar ni borrar credenciales) |
| E2E | **PASS** 167/167 en `f387294` (prod, lab y capture; eran 159). El último cambio (los enlaces de «Novedades confirmadas» y su prueba) queda para el CI |
| E2E capture, nuevas | Recorrido completo en el navegador: casilla → correo del curso → confirmar → correo de novedades → GET sin efecto → «Sí, quiero recibir novedades» → baja con el enlace del correo (GET sin efecto, POST sin Referer) → baja repetida → enlace usado no válido. También: baja antes de confirmar; sin casilla; enlace de baja inventado o vacío; cabeceras; la ayuda explica la baja; los enlaces de la pantalla confirmada existen; axe y sin desborde en los 6 anchos |
| E2E prod, nuevas | Con la configuración por defecto: `/novedades/baja` y `/confirmar?p=novedades` dan 404; `POST /api/preferences` 503; GET a la API 405 |
| Smoke | **PASS**. Las dos rutas nuevas dan 404 con `noindex`, y `POST /api/preferences`, 503 `no-store` |
| `check:artifacts` | **PASS**: nada privado en `.next/` ni en `public/` |
| Mutaciones (cada una se revirtió con git y se verificó el árbol limpio) | Las 6 se detectaron:<br>- la baja no revoca enlaces;<br>- un pedido posterior borra la baja;<br>- se acepta una credencial vencida;<br>- se reenvía novedades en cada confirmación;<br>- se registra la casilla con novedades apagadas;<br>- la baja duplica eventos.<br>La primera sobrevivía al principio, porque el segundo control de la confirmación la tapaba; se agregó una aserción directa sobre la base |
| Revisión visual | Capturas a 390 y 1440 px en `docs/progress/evidence/dev-12/`: confirmar novedades, novedades confirmadas, baja y baja registrada. Las de novedades son anteriores al arreglo de la miga de pan: todavía muestran «Recursos», que ahora no aparece. No hay vista en el prototipo: siguen el patrón de `/confirmar` (estado, H1 con acento, un botón principal y aviso de que abrir el enlace no hace nada) |

**Quedó sin ejecutar** (fuera de alcance o requiere aprobación):
- correo real con Resend (sigue apagado; solo el fake);
- prueba en el VPS con el proxy real (límite por origen con la IP real);
- lectores de pantalla y navegadores distintos de Chromium (DEV-14).

## Defectos y limitaciones
- **Corregido durante el ticket:** la pantalla «Novedades confirmadas» enlazaba a `/recursos`, que da 404 mientras no haya recursos aprobados. Ahora lleva a la formación, y una prueba comprueba que sus enlaces existen.
- **Corregido durante el ticket:** posible interbloqueo entre confirmar y «pedir otro enlace» (orden de bloqueos de DEV-10).
- **Limitación conocida:** quien no tenga el enlace de baja no puede darse de baja desde el sitio; falta un canal de soporte aprobado.
- **Limitación conocida:** sin centro de preferencias, sin baja con un clic para clientes de correo (S06) y sin política de retención aplicada.
- **Limitación conocida:** el correo de novedades sale en el mismo lote del procesador que confirmó la dirección. No hay demora entre ambos correos.

## Decisiones nuevas
- **ADR-0014**, de la 1 a la 9: propósitos separados, envío tras probar la dirección, interruptor, estados, enlace de baja, sin recuperación propia, trazabilidad, orden de bloqueos y pantallas.
- **ADR-0011 §7** queda reemplazado en parte por ADR-0014.
- **ADR-0013** pasa a «Aprobada (PR #10)».

## Impacto
- **Con la configuración por defecto:** la casilla de novedades ya no aparece en los formularios (antes aparecía y solo dejaba constancia). Las rutas nuevas dan 404 sin base de datos. Nada más cambia para el público.
- **Para habilitar las novedades hacen falta:**
  1. aprobar los textos (casilla, correo y pantallas) y la política de consentimiento y retención (gate Legal);
  2. tener remitente y dominio aprobados (gate Captación);
  3. definir el canal de soporte;
  4. encender `MARKETING_ENABLED` en staging (DEV-15).

## Gates pendientes
- **Legal:** textos de novedades y de baja, versión del aviso, conservación de eventos de consentimiento, canal de soporte y derechos de acceso, rectificación y borrado.
- **Captación:** cuota real del proveedor, incluidos los correos de novedades; remitente con SPF, DKIM y DMARC.
- **Visual:** pantallas de confirmación de novedades y de baja (no estaban en el prototipo).
- **Lanzamiento:** sin cambios respecto de DEV-11.

## Siguiente paso
DEV-13: instrumentación y UTMs con privacidad (incluye `roadmap_delivery_success`, que quedó pendiente de DEV-11).
