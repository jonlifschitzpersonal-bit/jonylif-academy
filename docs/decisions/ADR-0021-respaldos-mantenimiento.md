# ADR-0021 — Copias de la base, restauración, modo mantenimiento y entrada de producción (DEV-16)

- **Estado:** etapas 1 (local), 2 (staging) y 3 (producción cerrada) implementadas y ensayadas; ver las actualizaciones de la [etapa 2](#actualización-2026-12-16-etapa-2-en-staging) y de la [etapa 3](#actualización-2026-12-16-etapa-3-producción-preparada-y-cerrada). Abrir producción es A4.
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
3. **Destino: R2 propio**, por la API S3 firmada con SigV4 (`aws4fetch`, MIT, sin dependencias). *Reemplazada en la etapa 2 por un Worker que solo escribe: ver la [actualización](#actualización-2026-12-16-etapa-2-en-staging). Los prefijos y las reglas de ciclo de vida siguen.*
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

## Actualización 2026-12-16: etapa 2 en staging

**Aprobación:** el 2026-12-16 el propietario aprobó la etapa 2 (E1 a E7) y pidió que la hiciera entera Claude Code («aprobado y hacelo todo vos»).

### Cambia la decisión 3: las copias entran a R2 por un Worker que solo escribe

- **Por qué:** la sesión de Cloudflare no tenía permiso para crear tokens de API, así que no había cómo darle al VPS un token S3 sobre el bucket. En vez de pedir otro permiso, se tomó una opción más estricta que la original.
- **Cómo funciona:** el Worker `jonylif-academy-backup-intake` (`workers/backup-intake/worker.js`, en workers.dev) recibe la copia y la guarda en el bucket `jonylif-academy-backups` con un binding de R2.
  - El VPS **solo puede escribir**: no puede leer, listar ni borrar. Con el token S3 original, el VPS también podía leer.
  - Acepta solo `PUT`, con el nombre exacto que arma `db:backup` (`daily|weekly/academy-<entorno>-<fecha>-s<esquema>.jlab`) y el sobre `JLAB1`.
  - Tiene un token por entorno. El Worker guarda solo el SHA-256 de cada token y lo compara en tiempo constante. Con el token de staging no se puede escribir una copia de producción.
  - Nunca pisa un objeto (412) y rechaza bodies vacíos o de más de 50 MB.
  - Los registros del Worker (observability) están apagados.
- **Variables nuevas del VPS:** `BACKUP_INTAKE_URL` y `BACKUP_INTAKE_TOKEN`, en reemplazo de las cuatro `BACKUP_R2_*`. Se quitó `aws4fetch`.
- **Costo:** plan gratuito de Workers (100.000 pedidos por día); se usan 1 o 2 por día.
- **Para bajar una copia** se usa la cuenta de Cloudflare del propietario (panel o API), nunca el VPS.

### Avisos: el vigía

Un script de root (`/usr/local/sbin/jonylif-academy-vigia`) con su timer cada 5 minutos hace tres chequeos:
- **sitio:** el servicio está activo y responde 403 sin credencial de Access;
- **estado:** corre `ops:status` en su propia unidad, con el rol de reporte, y lee las alertas de su salida JSON;
- **copias:** la última copia no falló y hay una correcta en las últimas 26 horas.

Avisa por el bot de Telegram del VPS al segundo fallo seguido, recuerda cada 6 horas y avisa cuando se recupera. El aviso lleva solo el nombre del chequeo y el texto de la alerta (contadores), nunca datos de personas. Reemplaza al `OnFailure` previsto: un solo lugar decide cuándo avisar.

### Hallazgos de los ensayos, corregidos

- El control de nombres de la subida solo aceptaba minúsculas, y la hora va en mayúsculas (`T…Z`). La primera copia en el VPS falló, y la instalación se deshizo sola. Se corrigió en el PR #34: el nombre se arma en un solo lugar y una prueba lo lleva por el mismo camino que la copia real, Worker incluido.
- El vigía leía el código de salida de `ops:status` con `ExecMainStatus`. Como la unidad declara 1 y 2 como salidas aceptables, systemd informa 0, y además borra el identificador de la corrida al terminar. Con la base caída, el vigía decía «ok». Ahora lee la salida de esa corrida a partir del «Finished» que systemd deja en el registro. Mientras se corregía salió un aviso falso por Telegram, cerrado con su recuperación.

### Clave privada sin frase de paso

La clave se generó sin frase de paso, porque el propietario pidió que todo lo hiciera Claude Code y la frase no puede pasar por el chat.
- Vive solo en la carpeta de operaciones del propietario (`backup-keys/`), fuera del repo y del VPS.
- **Pendiente del propietario:** guardarla en su gestor de contraseñas.
- Si quiere frase de paso, se genera un par nuevo con `BACKUP_KEY_PASSPHRASE` en su terminal y se cambia la clave pública del VPS. La clave vieja se guarda mientras haya copias cifradas con ella (28 días).

## Actualización 2026-12-16: etapa 3, producción preparada y cerrada

Aprobada por el propietario el 2026-12-16 («si»). Producción quedó en `academia.jonathanlif.com.ar`, detrás de Access, en mantenimiento y con todas las funciones apagadas. Resultados en [backup-restore §6](../deployment/backup-restore.md) y [runbook §8](../deployment/runbook-release-rollback.md).

**Decisiones de esta etapa:**
1. **Una app de Access por entorno.** Staging sigue con «Academia staging», ahora solo en `staging-academia`. Producción tiene «Academia producción», con su propia audiencia (`ACCESS_AUD`) y su propia política «Solo el propietario». Así, una credencial de una no sirve en el origen de la otra. La política vieja era de la app y no se podía compartir.
2. **Migrar producción pide la referencia del proyecto escrita a mano** (`MIGRATION_CONFIRM_REF`, PR #36), además del host de Supabase y el certificado. Una URL equivocada no migra la base que no es.
3. **Mismo árbol de releases, enlaces separados** (`current` y `current-production`). Actualizar staging nunca pisa ni borra la release de producción: el script de actualización lo controla.
4. **Caché de Next separada:** la release enlaza `.next/cache` a `/var/cache/jonylif-academy`, y el servicio de producción ve ahí su propia carpeta (`BindPaths`). No comparte nada con staging.
5. **El mismo par de claves de copias para los dos entornos.** Hay una sola clave privada que guardar. Los tokens de entrada sí son distintos: cada uno escribe solo los nombres de su entorno.
6. **El `robots.txt` gestionado de Cloudflare no se tocó.** Es una opción de toda la zona `jonathanlif.com.ar`, no por hostname, y apagarla cambia el `robots.txt` de los otros sitios de la zona. Hoy se sirve antes de Access con `Allow: /`, pero todas las páginas piden login. Queda como decisión del propietario antes de A4 (RL-08).

**Defecto D3 (abierto, antes de A4):** `robots.txt`, el sitemap y la portada se generan al armar la release, con `INDEXING_ENABLED` apagado. Prender el flag en el servidor da un resultado mezclado: el curso pasa a `index` con su `canonical` correcto, pero `robots.txt` sigue con `Disallow: /`, el sitemap vacío y la portada en `noindex`. Hay dos salidas: tratar la indexación como opción de armado, como la analítica, con un control que rechace un servidor distinto de su release; o generar esas rutas al pedirlas. Se decide y se corrige antes de abrir.

**Lugar en Supabase:** el plan Free da 2 proyectos activos por persona, sumando todas sus organizaciones. El proyecto viejo de `us-west-2` ya estaba pausado (no cuenta); el lugar lo liberó el propietario borrando otro proyecto suyo.

## Actualización 2026-12-16: defecto D3 corregido

Aprobado por el propietario («si» a corregirlo para que se decida al pedir, probado en staging y sin tocar producción).

**Decisión:** la indexación se decide en el servidor, al pedir cada página, no al armar la release. Se descartó tratarla como opción de armado (como la analítica) porque obligaría a publicar en producción una release distinta de la probada en staging.
- La cabecera `X-Robots-Tag: noindex, nofollow` de todo el sitio la pone el proxy al responder, leyendo la configuración al arrancar (con una configuración inválida, `noindex`). Antes estaba en `next.config.ts` y quedaba fija al armar. Las rutas que nunca se indexan (confirmación, baja y entrega) la siguen teniendo siempre.
- `robots.txt`, el sitemap y las páginas públicas (inicio, curso, ayuda, legales, biblioteca y roadmap) se arman al pedirlas. Los metadatos del layout se calculan en cada armado.
- El 404 sigue armado de antemano y siempre es `noindex`.
- **Límite conocido:** la ficha de cada recurso (`/recursos/[slug]`) sigue armada de antemano. Armarla al pedirla hacía que un slug inexistente devolviera el 404 desde adentro de la página, y WebKit se colgaba al navegar desde ahí (la prueba E2E lo detectó). Hoy no hay recursos publicados. Si se publica uno con la indexación prendida, su ficha queda `noindex` y sin `canonical`: falla para el lado seguro. Se resuelve con DEV-17.

**Prueba:** `npm run smoke:indexing` (en `npm run check`, en la CI y sobre el artefacto de cada release) arranca la misma build con la indexación apagada y prendida. Contra el código anterior falló en 5 comprobaciones; con la corrección, 13 de 13.

## Actualización 2026-12-16: `robots.txt` gestionado de Cloudflare

**Decisión del propietario** («ok», 2026-12-16): queda **prendido** en toda la zona `jonathanlif.com.ar`, y se revisa el día de abrir la academia (A4).

- Es una opción de la zona, no del hostname: apagarla cambiaría también el `robots.txt` del sitio principal, coco, fncred y alumensura.
- Mientras producción esté cerrada no molesta, porque todas las páginas piden login.
- Al abrir con la indexación prendida tampoco choca: Cloudflare antepone su bloque (`User-agent: *`, `Allow: /` y señales de contenido con `ai-train=no`) al `robots.txt` de la app, que también permite indexar.
- **Al abrir:** comprobar desde afuera el `robots.txt` combinado de `academia` (que el sitemap siga anunciado y que no quede ningún `Disallow: /` general), como parte del paso 7 del [runbook](../deployment/runbook-release-rollback.md).
