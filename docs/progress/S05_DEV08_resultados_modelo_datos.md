# Resultado DEV-08 — Modelo de datos, migraciones, roles y transacciones

**Fecha:** 2026-12-15 · **Rama:** `feat/DEV-08-datos` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `c9be0b4`, con DEV-07 mergeado (PR #6). Sin Docker en la PC (Windows 10 1909). El propietario eligió PostgreSQL embebido para las pruebas locales.

## Qué se implementó
- **Dependencias nuevas** (versión exacta):
  - `pg` 8.23.1, de runtime y solo en el servidor.
  - `@types/pg` 8.23.1 y `embedded-postgres` 17.12.0-beta.19 (PostgreSQL 17, MIT), de desarrollo.
  - El `postinstall` del binario se aprobó en `allowScripts`, fijado a la versión exacta para Windows x64 y Linux x64. Revisé el script: solo recrea symlinks declarados, y la lista está vacía.
- **Esquema `academy`** (`db/migrations/0001_captacion_inicial.sql`): las 10 tablas de P03 §4, con invariantes en la base. Detalle en ADR-0010 §4.
- **Rol `academy_app`:**
  - Privilegios mínimos por columna, sin DDL ni BYPASSRLS, y no es dueño de ningún objeto.
  - RLS activa en todas las tablas.
  - Sin acceso para `PUBLIC`, `anon` ni `authenticated`.
- **Migrador** (`scripts/lib/migrate.ts`, `npm run db:migrate`):
  - Aplica en orden, una transacción por archivo, con lock y checksum inmutable.
  - Guarda que rechaza hosts no locales, sin mostrar credenciales en el error.
- **Servidor:**
  - `src/server/db/client.ts`: pool con TLS verificado fuera de local, y `withTransaction`.
  - `src/server/env.ts`:
    - Exige `DATABASE_URL` si se activa la captación o la entrega.
    - Rechaza los roles `postgres`, `service_role`, `supabase_admin` y `academy_app` directo.
    - Los mensajes de error no incluyen valores.
- **Email:** `src/domain/contacts/email.ts` implementa la normalización y la deduplicación con la política explícita de ADR-0010 §6.
- **Arnés de pruebas** (`tests/db/global-setup.ts`):
  - PostgreSQL 17 temporal, con puerto libre y contraseñas aleatorias.
  - Roles emulados de Supabase (`anon`, `authenticated`) y una base plantilla migrada.
  - Cada archivo de pruebas trabaja sobre una copia propia, y al terminar se borra todo.

## Comandos y resultados
Entorno: Windows 10 Pro 10.0.18363, Node 24.24.0, npm 11, PostgreSQL 17.12 (embebido).

| Comando | Exit | Resultado |
|---|---|---|
| `npm ci` (limpio) | 0 | 0 vulnerabilidades |
| `npm run lint` / `typecheck` | 0 | sin errores |
| `npm test` (unitarias) | 0 | **119/119**: email 20, migrador 4, env +2 |
| `npm run test:db` (integración SQL) | 0 | **25/25**, ~22 s |
| `npm run build` | 0 | sin cambios de rutas |
| `npm run check:artifacts` | 0 | 403 archivos y 52 marcadores, sin hallazgos. `pg` no aparece en `.next/static` |
| `npm run smoke` | 0 | OK |
| `npm run test:e2e` | 0 | **107/107** (sin regresiones de frontend) |
| `npm run check` (todo lo anterior, en orden) | 0 | 1 min 53 s |
| `npm run db:migrate` sin variable | 2 | pide `MIGRATION_DATABASE_URL` |
| `npm run db:migrate` con host remoto ficticio | 1 | lo rechaza; la contraseña no aparece en la salida |

**Mutaciones** (para comprobar que las pruebas detectan fallos; luego se restauró la migración):
- Cambié el índice único de «una verificación vigente» por uno no único y le di a `anon` `SELECT` sobre contactos.
- Resultado: **3 pruebas fallaron**, como se esperaba.
- No quedaron procesos de PostgreSQL ni carpetas temporales.

## Cobertura de la matriz P03 §10
| ID | Qué se prueba aquí | Estado |
|---|---|---|
| BE-01 | Base vacía, migrada dos veces (la segunda no aplica nada). Forma igual a la plantilla. Checksum alterado: se rechaza. Migración rota: no deja nada | PASS |
| BE-02 | `anon` y `authenticated` sin acceso a ninguna tabla, al esquema de migraciones ni a funciones. RLS en todas las tablas. El rol de la app no es superusuario, no elude RLS y no es dueño. No puede cambiar emails, borrar, truncar, hacer DDL ni desactivar RLS | PASS (PostgreSQL). Data API y advisors de Supabase: **NOT RUN** (DEV-15) |
| BE-04 | Base de datos: 8 conexiones simultáneas con el mismo email y propósito crean 1 contacto y 1 intención | PASS (base). Clave de idempotencia y mensaje lógico: DEV-09/10 |
| BE-05 | Base de datos: propósitos independientes para el mismo contacto; un alta no crea preferencia de marketing | PASS (base). Flujo: DEV-09 |
| BE-07 | Base de datos: 8 consumos simultáneos del mismo token; gana uno y hay un solo acceso | PASS (base). Endpoint POST: DEV-10 |
| BE-10 | Transacción con fallo en el outbox: no quedan contacto, intención ni verificación. Base caída: error, sin éxito simulado | PASS |
| Otras | Reemisiones simultáneas dejan 1 verificación vigente. Contador de rate limit atómico. Propósito cruzado imposible. `consent_events` append-only. Outbox sin payload en estado terminal | PASS |
| BE-03, 06, 08, 09, 11–18 | Dependen de endpoints, worker, entrega y preferencias | DEV-09 a DEV-12 |

## Defectos
Ninguno. Se quitó una directiva de ESLint que sobraba.

## Limitaciones
- `embedded-postgres` no emula Supabase entero (PostgREST, Storage, advisors, pooler). Las comprobaciones propias de Supabase y la prueba de restauración quedan para staging (DEV-15), con aprobación.
- **Política de borrado y conservación de PII:** pendiente del propietario. No hay datos reales.
- Sin Supabase, Resend ni credenciales reales. D-S05-02 sigue como propuesta.

## Gates
- **Siguen pendientes:** Legal (incluye la conservación de datos), Captación, Lanzamiento y Visual.

## Siguiente ticket
DEV-09: endpoints de solicitud, formularios, validación, deduplicación, idempotencia y rate limit, con flags apagados por defecto.
