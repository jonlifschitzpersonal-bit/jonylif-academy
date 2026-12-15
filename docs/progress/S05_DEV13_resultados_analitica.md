# Resultado DEV-13: analítica propia mínima, UTMs, reporte y observabilidad

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-13-instrumentacion`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `f54651f`, con DEV-12 mergeado (PR #11). En esta rama DEV-12 pasa a HECHO y ADR-0014 a «Aprobada (PR #11)».

Antes de este ticket, `ANALYTICS_ENABLED` existía pero no conectaba con nada: no se medía nada y no se leían las UTMs.

El propietario aprobó el plan con cinco decisiones:
1. sin identificador de sesión;
2. campaña solo en la página de llegada, guardada con la solicitud y solo con la analítica encendida;
3. entrega del correo y descarga de R00 en NA (D-S05-09), midiendo clics y aperturas de la guía;
4. retención propuesta de 30 días y 12 meses, con script probado y sin programar;
5. todo apagado por defecto, con datos sintéticos.

## Qué se implementó
El detalle está en ADR-0015, `docs/analytics/eventos.md` y `docs/analytics/operacion.md`.

- **13A · Diccionario y reglas de datos.**
  - `src/domain/analytics/events.ts`: los 17 eventos (14 activos, 2 NA y 1 futuro), páginas canónicas y esquema estricto del cuerpo.
  - `src/domain/analytics/campaigns.ts`: lista cerrada de campañas de S02 con saneo, alias histórico y código de video.
- **13B · Registro, UTMs y conteo sin duplicados.**
  - Migración 0003: `analytics_events` sin identificadores, `analytics_daily`, `intent_attribution`, el dominio `campaign_value` y los roles `academy_reporting` y `academy_retention`, con RLS.
  - Eventos de negocio (`src/server/analytics/record.ts`) en el punto exacto de la transición, dentro de la transacción y aislados con SAVEPOINT. Se emiten en `createIntent`, `confirmToken` y la entrega de la guía HTML.
  - `POST /api/events` (`src/server/analytics/http.ts`): vistas y clics con origen propio, esquema estricto, recurso publicado y topes por origen y diarios.
  - Navegador (`src/components/analytics/`): `TrackView` (una vista por montaje y por recurso) y `TrackedLink` (clic en descargas). El envío se decide al construir. La campaña de la URL viaja con las vistas y con la solicitud del formulario.
  - Medido en: inicio, curso, formulario de lista de espera, biblioteca, ficha, landing de R00 y «Descargar PDF». Nada en confirmación, baja, ayuda ni legales.
- **13C · Reporte y observabilidad.**
  - `src/server/analytics/report.ts` y `npm run analytics:report`: reporte semanal por cohortes con NA y CSV manual de YouTube. Muestra sintética en `evidence/dev-13/reporte-sintetico.{md,csv}`.
  - `src/server/analytics/retention.ts` y `npm run analytics:retention`: retención propuesta, sin programar.
  - `src/server/ops/status.ts` y `npm run ops:status`: cola, cuotas, volumen y alertas propuestas.

## Archivos
- **Nuevos:**
  - `db/migrations/0003_analitica.sql`
  - `src/domain/analytics/{events,campaigns}.ts`
  - `src/server/analytics/{record,http,report,retention}.ts`
  - `src/server/ops/status.ts`
  - `src/app/api/events/route.ts`
  - `src/components/analytics/{send.ts,TrackView.tsx,TrackedLink.tsx}`
  - `scripts/{analytics-report,analytics-retention,ops-status}.ts`
  - pruebas: `tests/unit/analytics-{campaigns,events,http,report}.test.ts`, `tests/db/analytics.test.ts`, `tests/e2e/prod/analitica-apagada.spec.ts`, `tests/e2e/capture/analitica{,-navegador}.spec.ts`
  - documentación: `docs/analytics/{eventos,operacion}.md`, ADR-0015
- **Modificados:**
  - servidor: `src/server/{env,intents/create,intents/http,verification/confirm,verification/http,delivery/http}.ts`, `src/domain/intents/contract.ts`
  - páginas: inicio, curso, lista de espera, biblioteca, ficha, landing y «gracias» de R00
  - componentes: `ResourceDetailView`, `DeliveryView`, `IntentForm`
  - configuración y scripts: `next.config.ts`, `package.json`, `.gitignore` (`/reports/`), `.env.example`, `scripts/{smoke-http,e2e-capture-server}.ts`
  - pruebas: `tests/db/{global-setup,helpers,permissions.test}.ts`, `tests/e2e/helpers.ts`
  - documentación: ADR-0014 (estado), índice de ADR, backlog

## Matriz AN-01 a AN-10

| ID | Estado | Evidencia |
|---|---|---|
| AN-01 | PASS | Diccionario versionado. La base acepta exactamente los eventos activos y las páginas, y una prueba lo compara con la migración. Cuerpo estricto. Columnas fijadas. Un canario sin correo ni IDs tras un recorrido completo |
| AN-02 | PASS | Apagado por defecto: API 503 sin tocar la base, ningún script del sitio con `/api/events` (E2E prod y build verificado), smoke 503. Producción sin aviso aprobado: cerrado |
| AN-03 | PASS | Con el build con analítica: una vista por navegación, el prefetch no cuenta, recargar y navegar en el cliente sí. Los clics no cuentan como transferencias (`*_download_success` = NA) |
| AN-04 | PASS | Solicitud y confirmación una sola vez frente a replay, doble clic, pedido repetido, recuperación y 6 confirmaciones simultáneas. Opt-in solo con su enlace. Escenario obligatorio de P04 §5 en base real |
| AN-05 | PASS | Solicitud, aceptación del proveedor (`provider_accepted`), entrega (NA) y archivo (NA) separados. Guía abierta medida por el servidor |
| AN-06 | PASS | Lista cerrada, minúsculas, valores peligrosos descartados, desconocido = `unknown`, alias de lectura, sin UTMs en enlaces internos. Una campaña mal formada no frena el alta |
| AN-07 | PASS (alcance local) | Sin cookies, almacenamiento ni sesión; nada en páginas con credenciales. La política de consentimiento de la medición queda para el gate Legal |
| AN-08 | PASS | Reporte por cohortes con maduración, semana local (prueba del domingo 23:30 contra el lunes UTC), solo el entorno pedido, 0 frente a NA, denominadores conocidos y CSV de YouTube validado |
| AN-09 | PASS | Permisos por rol probados en PostgreSQL 17 (app solo inserta; reporte sin personas ni payload; retención solo analítica). RLS en las 14 tablas. Topes probados. Retención concurrente sin perder ni duplicar |
| AN-10 | PASS | Sin permiso para registrar, el alta y la confirmación se completan y el log anota solo el SQLSTATE. La API responde 204 aunque falle la escritura |

## Pruebas
| Prueba | Resultado |
|---|---|
| `npm run check` completo (lint, typecheck, unitarias, base, build, artefactos, smoke y E2E) | **PASS**. Unitarias: 248. Base: 110. E2E: 173 aprobadas y 3 omitidas (ver abajo) |
| Unitarias nuevas (45) | Campañas, diccionario, cuerpo del navegador, API de eventos y reporte |
| Base nuevas (16, PostgreSQL 17 embebido) | Escenario obligatorio con handlers reales, carreras, novedades, apagado, fallo, columnas, canario, restricciones, permisos de 3 roles, retención concurrente, semana local, bytes por evento y estado operativo |
| E2E prod (3) | Analítica apagada: sin pedidos ni código y API 503 |
| E2E capture (3) | Servidor encendido: campaña con la solicitud, replay sin sumar, confirmar con el botón y endpoint con validación |
| E2E del navegador con analítica (3) | **PASS** con un build hecho con `ANALYTICS_ENABLED=true` (vistas, prefetch, recarga, navegación, formulario con campaña y páginas con credenciales sin eventos). Con el build por defecto quedan **omitidas** (NOT RUN): se ven como las 3 omitidas del `check` |
| Resto de E2E sobre el build con analítica | 125 PASS. Fallan solo las 2 de «analítica apagada» (esperable) y 2 de layout por la consola (ver defectos) |
| Mutaciones (8; cada una revertida y con el árbol limpio verificado) | Las 8 detectadas. La de «confirmaciones por día en vez de cohorte» sobrevivía al principio por una coincidencia numérica de la prueba; se reforzó la prueba |
| Smoke | **PASS**. `POST /api/events` 503 `no-store` |
| `check:artifacts` | **PASS** |

**Quedó sin ejecutar** (fuera de alcance o requiere aprobación):
- analítica en staging ni en producción (gate Legal y DEV-15);
- Firefox y WebKit, y lectores de pantalla (DEV-14);
- comprobar advisors de Supabase sobre un proyecto real (no hay proyecto aprobado).

## Defectos y limitaciones
- **Limitación conocida:** el envío del navegador se fija al construir. Si el build tiene analítica y el servidor no, cada vista recibe 503 y Chrome lo anota en la consola. Se vio en 2 pruebas de layout que exigen consola limpia. La regla operativa es construir y ejecutar con el mismo flag (`docs/analytics/operacion.md`).
- **Limitación conocida:** construir con `ANALYTICS_ENABLED=true` exige `DATABASE_URL` y `RATE_LIMIT_SECRET` también en el build (la validación de configuración falla cerrado).
- **Limitación conocida:** sin sesiones, las tasas por visita salen NA. «Llegadas» son vistas con campaña y una recarga suma otra.
- **Limitación conocida:** la campaña solo se conserva si la persona se anota en la misma página a la que llegó. Si navega antes, la solicitud queda como desconocida.
- **Limitación conocida:** opt-ins, aperturas de la guía y clics no tienen campaña; se informan solo en el total.

## Decisiones nuevas
- **ADR-0015**, de la 1 a la 13.
- **D-S05-07** y **D-S05-08** confirmadas; **D-S05-09** resuelta; **D-S05-10** sigue como propuesta.
- **ADR-0014** pasa a «Aprobada (PR #11)».

## Impacto
- **Con la configuración por defecto:** nada cambia para el público. No hay código de medición en el navegador ni escrituras, y la API nueva responde 503.
- **La migración 0003** agrega tablas y roles, sin datos ni cambios en las tablas existentes.
- **Para encender la analítica hacen falta:**
  1. aprobar el aviso de privacidad y la retención (gate Legal);
  2. crear los roles de login de reporte y retención (P05);
  3. construir y ejecutar con el flag en staging (DEV-15).

## Gates pendientes
- **Legal:** aviso de privacidad que cubra la medición, retención de 30 días y 12 meses, celdas chicas y acceso interno al reporte.
- **Lanzamiento y P05:** roles y credenciales por entorno, timer de `ops:status` y canal de alertas, umbrales validados con volumen real, política de copias de respaldo.
- **Captación:** sin cambios respecto de DEV-12.

## Siguiente paso
DEV-14: QA transversal (Firefox y WebKit, accesibilidad manual, rendimiento, SEO, seguridad y protocolo con usuarios).
