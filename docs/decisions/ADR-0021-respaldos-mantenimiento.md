# ADR-0021 — Copias de la base, restauración, modo mantenimiento y entrada de producción (DEV-16)

- **Estado:** implementada en local (etapa 1), en revisión. Las etapas 2 y 3 necesitan aprobación propia.
- **Fecha:** 2026-12-16.
- **Contexto:**
  - S05_P05 §8 a §10: copias cifradas fuera del VPS, restauración en un destino descartable, vuelta atrás de código y configuración, y recuperación sin perder altas ni bajas.
  - El cierre de DEV-15 (plan-staging §12) dejó pendientes las copias y el `robots.txt` gestionado de Cloudflare.
- **Aprobación:** el 2026-12-16 el propietario aprobó la etapa 1 y las tres recomendaciones («si avanza»):
  1. producción en `academia.jonathanlif.com.ar`, con staging mudado a `staging-academia.jonathanlif.com.ar`;
  2. copias en un bucket de R2 propio de la academia;
  3. avisos por el Telegram del VPS.

## Decisiones

1. **Copia lógica, solo de datos, con un rol propio de lectura** (migración 0006).
   - El rol `academy_backup` es `nologin`, sin `BYPASSRLS`, con `select` y una política RLS de solo lectura sobre las 12 tablas con datos. También lee `academy_migrations.applied`.
   - Las tablas de vida corta (`rate_limits`, `request_idempotency`) no se copian: no hay nada que recuperar en ellas.
   - Una prueba exige que toda tabla del esquema esté clasificada: una tabla nueva sin clasificar rompe la CI.
   - La lectura va en una transacción `repeatable read read only`: todas las tablas en el mismo instante.
   - Esquema, roles y permisos no van en la copia: salen de las migraciones del repo en la versión de la copia. La restauración compara versión y checksum de cada migración.
2. **Cifrado híbrido con clave pública** (`src/server/backup/crypto.ts`).
   - Cada copia lleva una clave AES-256-GCM nueva, envuelta con RSA-4096 OAEP-SHA-256.
   - El VPS solo tiene la clave pública: escribe copias que no puede leer.
   - La clave privada la genera el propietario en su PC (`db:backup-keygen`, opcionalmente con frase de paso) y la guarda fuera del VPS y del repo, con un respaldo en su gestor de contraseñas.
   - El encabezado lleva la huella de la clave, la fecha, el entorno y la versión del esquema, sin datos de personas. Esos campos van autenticados.
   - Se eligió así en vez de `pg_dump` + `gpg` porque no instala nada en el VPS compartido (usa el Node 24 que ya corre la app) y no depende de herramientas del sistema.
3. **Destino: R2 propio**, por la API S3 firmada con SigV4 (`aws4fetch`, MIT, sin dependencias).
   - Prefijos `daily/` (se borran a los 7 días) y `weekly/` (domingos UTC, a los 28 días), con reglas de ciclo de vida del bucket.
   - La subida usa `If-None-Match: *`: nunca pisa un objeto.
   - El token de R2 tiene permiso de objetos solo sobre ese bucket. R2 no ofrece un permiso de solo escritura, así que el token también puede leer, pero sin la clave privada las copias no se abren.
   - Costo: plan gratuito de R2 (10 GB y un millón de escrituras por mes); una copia de hoy pesa unos KB.
4. **Objetivos de recuperación (propuesta de P05, no garantías):** una copia diaria, más una antes de cada migración.
   - RPO (cuántos datos se pueden perder) de 24 horas o menos.
   - RTO (cuánto se tarda en volver) de 4 horas o menos.
   - Si el propietario no acepta perder hasta 24 h de altas, la captación no se prende con este esquema: se sube la frecuencia antes.
5. **Restaurar nunca reenvía ni revive.**
   - La restauración solo carga sobre una base migrada y vacía, todo en una transacción.
   - Lo que estaba pendiente en la cola de correos queda `cancelled` y sin contenido.
   - El trigger que exige una intención confirmada para dar acceso se apaga solo durante la carga: un acceso histórico cuya intención cambió después es válido. Al terminar, se verifica que quedó activo.
   - El ensayo (`db:restore-drill`) corre en un PostgreSQL 17 descartable y controla cinco cosas: cantidades por tabla, bajas y retiros de consentimiento, cola sin pendientes, RLS y permisos.
   - **Nunca se restaura una copia sobre producción por defecto:** borraría altas y bajas posteriores. La recuperación de producción es un procedimiento aparte, con aprobación específica ([runbook](../deployment/runbook-release-rollback.md) §5).
6. **Modo mantenimiento** (`MAINTENANCE_MODE=true` y un reinicio).
   - Toda ruta, incluidos los estáticos, responde 503 con una página neutra: sin formularios, scripts ni recursos externos, y con `no-store`, `Retry-After: 600` y `noindex`. La API responde 503 en JSON.
   - Va después de Access: en staging, sin login, ni la página de mantenimiento se ve.
   - El procesador de correos no envía mientras dure; las copias siguen.
   - Es la vuelta atrás inicial cuando no hay una versión anterior buena (P05 §9).
   - La página usa la fuente y los colores del sistema (`Canvas` y `CanvasText`), no los de la marca. Tiene que funcionar aunque la release esté rota, sin cargar fuentes ni CSS del build. Es una excepción de marca acotada a esta página.
7. **Producción** (para la etapa 3, decidido el 2026-12-16):
   - `academia.jonathanlif.com.ar` pasa a ser producción y staging se muda a `staging-academia.jonathanlif.com.ar`, detrás de Access.
   - Los dos envían desde el dominio de Resend que ya está verificado, con claves separadas. Resend Free admite un solo dominio.
   - Producción tiene su propio proyecto Supabase Free en la cuenta personal, en São Paulo, y su propio servicio, puerto y configuración.
8. **Avisos:** al mismo bot de Telegram del VPS, desde el servidor, con el nombre del evento y un contador; nunca datos de personas. Se configuran en la etapa 2.

## Alternativas descartadas

- **`pg_dump` del sistema en el VPS:** obliga a instalar `postgresql-client-17` del repositorio de PGDG en un host compartido.
- **Copias desde GitHub Actions:** el repo es público y los registros de los workflows también; además pondría la credencial de la base en GitHub.
- **Copias de Supabase:** el plan Free no ofrece copias descargables.
- **Restaurar con `session_replication_role = replica`:** apaga también las claves foráneas y requiere superusuario.

## Consecuencias

- Hay una clave más que cuidar: sin la clave privada, las copias no sirven. El runbook pide un ensayo de restauración periódico con la clave guardada, no solo el día que se genera.
- Los datos borrados por retención o por una baja siguen hasta 28 días en las copias semanales. Esto entra en la política de conservación del gate Legal.
- Una tabla nueva obliga a clasificarla (copia o vida corta) en `src/server/backup/tables.ts` y a darle permiso al rol de copias en su migración.
