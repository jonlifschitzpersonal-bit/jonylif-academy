# ADR-0010 — Modelo de datos de captación, migraciones y PostgreSQL local

- **Estado:** Implementada, en revisión (DEV-08)
- **Fecha:** 2026-12-15
- **Contexto:** S05_P03 §4 y §10 (BE-01, BE-02, BE-04, BE-07, BE-10), `specs/flow-contracts.md`. No hay Docker en la PC (Windows 10 1909; Docker Desktop exige 22H2). El propietario eligió **PostgreSQL embebido** para las pruebas locales.

## Decisiones

1. **PostgreSQL local desechable con `embedded-postgres` 17.12.0-beta.19 (devDependency, MIT).** Binarios oficiales de PostgreSQL 17 en un paquete npm; las pruebas crean un clúster en una carpeta temporal, con puerto libre y contraseñas aleatorias, y lo borran al terminar. Sin Docker ni Supabase CLI. Se fija la línea 17 (no la 18/19) por ser la mayor que Supabase ofrece de forma general; se revisa al crear el proyecto (DEV-15). La etiqueta `beta` es del empaquetado npm, no de PostgreSQL.
   - Su `postinstall` solo recrea symlinks declarados en `native/pg-symlinks.json` (lista vacía en Windows). Aprobado en `allowScripts` de npm 11 **fijado a la versión exacta** para Windows x64 y Linux x64 (CI). Cualquier otra versión vuelve a pedir aprobación.
   - Limitación: no emula Supabase entero (Data API/PostgREST, Storage, advisors). Se emulan sus roles `anon` y `authenticated` para probar que no tienen acceso. Las comprobaciones propias de Supabase (advisors, Data API, restauración) quedan para staging (DEV-15), como pide P03 §4.
2. **Driver `pg` 8.23.1 (dependency).** Conexión solo desde servidor (`src/server/db/client.ts`), pool chico, TLS con `rejectUnauthorized` fuera de local. Sin ORM. Las operaciones críticas se hacen en **una** transacción (`withTransaction`), nunca con varias llamadas REST.
3. **Migraciones SQL versionadas** en `db/migrations/NNNN_nombre.sql`, aplicadas por un migrador propio (`scripts/lib/migrate.ts`): orden por versión, una transacción por archivo, `pg_advisory_lock`, tabla `academy_migrations.applied` con checksum SHA-256 (finales de línea normalizados). Una migración aplicada que cambia, o una versión en la base que no está en el repo, detiene el proceso. No hay «down» ni reset de bases existentes. **Guarda:** solo migra hosts locales (`localhost`, `127.0.0.1`, `::1`); migrar staging/producción se habilita en DEV-15 con credencial propia y aprobación. La credencial de migración (`MIGRATION_DATABASE_URL`) es distinta de la de la aplicación (`DATABASE_URL`) y nunca se imprime.
4. **Esquema `academy`, no expuesto.** Tablas: `contacts`, `intents`, `verifications`, `consent_events`, `marketing_preferences`, `resource_access`, `access_sessions`, `outbox`, `request_idempotency`, `rate_limits` (P03 §4; `outbox` cubre `delivery_attempts`). Sin datos semilla.
   - Ids opacos (`gen_random_uuid`), `timestamptz` y reloj de la base (`now()`) para fechas y expiración.
   - Solo hashes de 32 bytes para tokens, credenciales de sesión, claves de idempotencia y buckets de rate limit; nunca el valor crudo.
   - Invariantes en la base: una intención por contacto y propósito; la verificación y el acceso referencian `(intent_id, purpose)` para que el propósito no pueda cruzarse; **una sola verificación vigente por intención** (índice único parcial: reemitir obliga a revocar la anterior en la misma transacción); `confirmed` ⇔ `confirmed_at`; acceso a recurso solo para `roadmap_delivery` **confirmada** (trigger), único por intención/recurso/versión; `consent_events` append-only (trigger, también para el dueño); preferencia de marketing distinta de `not_granted` exige evento de evidencia; outbox con clave de envío única y **sin payload en estado terminal**; error saneado ≤ 300 caracteres.
5. **Rol `academy_app` (NOLOGIN) con privilegios mínimos.** Cada entorno crea su rol de login que hereda de él (operación, fuera de las migraciones). Sin propiedad de objetos, sin DDL, sin BYPASSRLS; permisos por columna (p. ej. no puede cambiar `email`/`email_key`, ni borrar contactos, intenciones, eventos u outbox; solo borra en `request_idempotency` y `rate_limits`, que caducan). RLS activa en todas las tablas con una única política para `academy_app`: defensa adicional, no la barrera principal. `PUBLIC`, `anon` y `authenticated` sin ningún privilegio ni `EXECUTE` en funciones. La configuración valida que `DATABASE_URL` no use `postgres`, `service_role`, `supabase_admin` ni `academy_app` directo, y la exige si se activa captación o entrega.
6. **Email (P03 §4):** se recortan espacios; dominio en minúsculas; la parte local se guarda tal cual y la clave de deduplicación (`email_key`) la compara sin mayúsculas. No se quitan puntos ni `+etiqueta`. Se rechazan con motivo: comillas, no ASCII (incluye dominios internacionalizados) y literales IP. Máximo 254.

## Fuera de alcance (tickets siguientes)

Endpoints, idempotencia y rate limit aplicados (DEV-09); emisión/consumo de tokens, outbox y worker, cifrado del payload (DEV-10); entrega de R00 (DEV-11); preferencias y baja (DEV-12). Política de borrado y conservación de PII: **pendiente del propietario antes de tratar datos reales** (gate Legal/Captación); hoy no hay datos.

## Consecuencias

- `npm run test:db` levanta PostgreSQL 17 real; corre en `npm run check` y en la CI (Linux, sin red ni secretos). Agrega ~22 s y ~100 MB de binarios en `node_modules` (solo desarrollo; `pg` es la única dependencia de runtime nueva).
- Supabase real sigue sin crearse; D-S05-02 continúa como propuesta.
