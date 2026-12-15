# Resultado DEV-09 — Solicitudes: API, formularios, validación, deduplicación, idempotencia y límites

**Fecha:** 2026-12-15 · **Rama:** `feat/DEV-09-solicitudes` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `26d3a31`, con DEV-08 mergeado (PR #7). El propietario aprobó el plan con tres decisiones:
- La casilla de novedades guarda solo la evidencia de la solicitud.
- Se quita el campo nombre.
- Límites iniciales: 10 cada 10 min por origen, 5/h por correo y propósito, y 60/día en total.

No se agregaron dependencias.

## Qué se implementó
- **API `POST /api/intents`:**
  - Archivos: `src/app/api/intents/route.ts` y `src/server/intents/{http,create,keys}.ts`.
  - Una transacción por alta: idempotencia → límites → contacto → intención → evidencia → resultado.
  - Respuesta neutral 202. Errores: 400, 403, 409, 413, 415, 422, 429 y 503, sin detalles internos. Detalle en ADR-0011.
- **Contrato compartido** (`src/domain/intents/contract.ts`): esquema estricto, tipos de respuesta y textos de error del campo correo.
- **Configuración** (`src/server/env.ts`):
  - Variables nuevas: `RATE_LIMIT_SECRET` (obligatoria con captación, de 32 caracteres o más), `TRUSTED_IP_HEADER` e `INTENT_LIMIT_*`.
  - **Guarda:** `CAPTURE_ENABLED` se rechaza en staging y producción hasta DEV-10.
- **Interruptores por propósito** (`src/server/capture.ts`):
  - Curso: `CAPTURE_ENABLED`.
  - Roadmap: además `ROADMAP_DELIVERY_ENABLED` y R00 publicado.
  - Se evalúan en cada petición, en la API y en las páginas.
- **Interfaz:**
  - `IntentForm`, `CaptureFlow` y `FlowSteps`.
  - Página `/curso/claude-code/lista-de-espera` (404 con la captación apagada).
  - CTA en el bloque de lista de espera del curso, solo con la captación encendida.
  - Formulario dentro de `/recursos/roadmap` cuando su captación esté abierta (hoy 404: R00 no está publicado).
  - Estilos `.form`, `.field`, `.check`, `.flow-*`, tomados del prototipo S04 P04.
- **Laboratorio** (solo `next dev`):
  - `/laboratorio/flujos`, con un transporte simulado para revisar cada estado.
  - `/laboratorio/recursos/roadmap?formulario=1`.
- **Pruebas E2E con backend real:** `scripts/e2e-capture-server.ts` levanta PostgreSQL embebido más `next start`, con la captación encendida solo en ese proceso. Es el proyecto Playwright `capture`.
- **Smoke:** suma la lista de espera (404) y `POST /api/intents` (503, no-store) con la configuración por defecto.
- **Documentación:**
  - Nuevo ADR-0011. ADR-0010 queda como aprobada (PR #7).
  - `.env.example` con las variables nuevas.
  - DEV-08 pasa a HECHO.

## Comandos y resultados
Entorno: Windows 10 Pro 10.0.18363, Node 24.24.0, npm 11, PostgreSQL 17.12 (embebido) y Chromium de Playwright 1.66.

| Comando | Exit | Resultado |
|---|---|---|
| `npm run lint` / `typecheck` | 0 | sin errores ni avisos |
| `npm test` (unitarias) | 0 | **139/139**: handler HTTP 16 y env +4 |
| `npm run test:db` (integración SQL) | 0 | **42/42**: 17 nuevas de alta |
| `npm run build` | 0 | `/api/intents`, `/curso/claude-code` y `/curso/claude-code/lista-de-espera` dinámicas; el resto sin cambios |
| `npm run check:artifacts` | 0 | 444 archivos y 52 marcadores, sin hallazgos. `pg` y `/api/intents` no exponen nada al cliente |
| `npm run smoke` | 0 | 13 GET y 1 POST, todos PASS |
| `npm run test:e2e` | 0 | **134/134** (prod, lab y capture; +27 de DEV-09) |
| `npm run check` (todo, en orden) | 0 | 2 min 19 s, tras corregir D-02. No quedaron procesos `postgres` ni carpetas temporales |

**Mutaciones** (para comprobar que las pruebas detectan fallos; después se restauró el código):
- Ignorar la huella del contenido en la idempotencia.
- No revertir al superar un límite.
- Quitar el control de `Origin`.

Resultado: **3 pruebas fallaron**, como se esperaba.

## Defectos encontrados y corregidos
- **D-01 · Envío antes de hidratar.** Si alguien enviaba el formulario antes de que cargara el JavaScript, el navegador hacía un GET nativo y **el correo quedaba en la URL**.
  - Corrección: botón deshabilitado hasta hidratar (`useSyncExternalStore`) y `method="post"` como resguardo.
  - Prueba nueva: el HTML del servidor trae el botón deshabilitado y el método POST.
- **D-02 · Limpieza del arnés en Windows.** Al cerrar `test:db`, el borrado de la carpeta temporal de PostgreSQL fallaba con EBUSY: el proceso todavía no había soltado los archivos. Las pruebas pasaban igual, pero `npm run check` terminaba con exit 1 y quedaba un clúster en `%TEMP%`.
  - Corrección: reintentos de `rmSync` (`maxRetries`) en el arnés de DEV-08 y en el servidor E2E.
  - Se borraron los dos clústeres huérfanos y no quedaron procesos `postgres`.
- **D-03 · Desborde a 320 px en el laboratorio del roadmap.** Lo causaba el selector de escenarios, que es solo del laboratorio, no el formulario. Corregido.

## Cobertura de la matriz P03 §10
| ID | Qué se prueba aquí | Estado |
|---|---|---|
| BE-03 | En el servidor: origen ajeno o ausente, tipo de contenido, cuerpo excesivo (también sin `Content-Length`), UTF-8 inválido, JSON roto, campos de más (incluido `__proto__`), tipos y propósitos no permitidos, correo inválido con su motivo, aviso desactualizado. En el cliente: el correo inválido no llega al servidor | PASS |
| BE-04 | Misma clave → mismo efecto, también con 8 simultáneas. Misma clave con otro contenido → 409 sin escribir. 8 claves distintas con el mismo correo → 1 contacto y 1 intención. Respuesta perdida y «Reintentar» → misma clave, sin duplicar (E2E). Doble clic → un envío | PASS. El «mensaje lógico» del outbox se prueba en DEV-10 |
| BE-05 | Curso y roadmap independientes con el mismo correo. Ninguno crea preferencia ni intención de marketing. La casilla deja solo la evidencia: no reactiva una baja y, sin marcar, no revoca un alta | PASS |
| BE-09 (parte) | Límites persistentes por correo y propósito, por origen y global. Un rechazo no escribe nada. Abuso simultáneo: 12 en paralelo con límite 5 → exactamente 5. La IP solo sale del proxy configurado | PASS. Reenvío y cooldown: DEV-10 |
| BE-10 | Base caída → error, sin éxito simulado (integración). Error de base → 503 genérico (unitaria) | PASS |
| BE-18 (parte) | Estados de carga, error de campo, error de servicio, sin conexión, límite, deshabilitado, aviso desactualizado y pendiente. Foco y anuncios. axe a 390 y 1440 px en formulario, error y pendiente. Sin desbordes en 6 anchos. Pasos con `aria-current` | PASS. Recuperación y entrega: DEV-10/11 |
| BE-19 (parte) | Sin correo en la URL, localStorage ni sessionStorage. El registro del servidor E2E no contiene correos ni claves. En la base, la clave, la IP y el correo de los contadores están solo como HMAC | PASS |
| BE-20 | Build, lint, typecheck, unitarias, integración, E2E y smoke. Con la captación apagada: 404 y 503 (fail closed). Sin regresiones de frontend | PASS |
| BE-06–08, 11–17 | Verificación, outbox, entrega y preferencias | DEV-10 a DEV-12 |

## Revisión visual contra el prototipo
Capturas en `docs/progress/evidence/dev-09/`: lista de espera con error y pendiente (390 y 1440 px), roadmap con formulario (390 px) y pendiente (1440 px) en el laboratorio, y el estado de carga.
- **Igual al prototipo:**
  - Migas.
  - Pasos «1. Solicitud / 2. Verificación / 3. Confirmación».
  - Dos columnas que pasan a una por debajo de 800 px.
  - Formulario claro con borde Stone, también dentro de la sección oscura del roadmap.
  - Casilla sin marcar con la etiqueta entera clicable.
  - Botón primario a todo el ancho.
- **Diferencias intencionales:**
  - Sin campo nombre (decisión del propietario).
  - Sin selector de escenarios, avisos de «simulación» ni placeholders `@example.test`.
  - El estado «Revisa tu correo.» reemplaza al formulario en la misma página (las vistas `verificar-*` son estados, no rutas). Usa un H2 con foco porque el H1 de la página no cambia.
  - Hasta DEV-10 no aparece «Solicitar otro enlace».

## Limitaciones
- **Sin verificación ni envío de correo (DEV-10):** una alta queda en `accepted_pending` sin mensaje en el outbox. Por eso la captación está bloqueada fuera de local y CI.
- **Origen sin proxy:** en local no hay límite por origen. La cabecera del proxy se define en staging (DEV-15).
- **Ventanas fijas:** los límites admiten ráfagas en el borde de una ventana. Es aceptable para el volumen previsto; se revisa en el gate Captación.
- **E2E en Windows:** Playwright termina el servidor E2E sin darle tiempo a limpiar. Su base queda en `test-results/e2e-capture/` (ignorado por git) hasta la corrida siguiente, que la borra al empezar.
- **Navegadores:** E2E solo en Chromium. Safari, Firefox y lectores de pantalla reales quedan para DEV-14.

## Gates
Siguen pendientes: Legal (incluye conservación de datos y el aviso de privacidad que enlazará el formulario), Captación (límites definitivos con la cuota de Resend), Lanzamiento y Visual.

## Siguiente ticket
DEV-10: adaptador de correo fake, verificación de propósito exacto (GET sin consumo y POST explícito), recuperación (`/api/intents/resend`), outbox con lease y quitar la guarda de staging/producción.
