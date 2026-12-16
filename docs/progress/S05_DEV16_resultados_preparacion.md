# Resultado DEV-16, etapas 1, 2 y 3: copias, restauración, vuelta atrás, operación, gates y producción cerrada

**Fecha:** 2026-12-16. **Rama:** `feat/DEV-16-respaldos`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida

`main` en `2a3c943`, con DEV-15 cerrado. El propietario aprobó el 2026-12-16 («si avanza») la propuesta en cuatro etapas y tres decisiones:
1. producción en `academia.jonathanlif.com.ar` y staging mudado a `staging-academia.jonathanlif.com.ar`;
2. copias en un bucket de R2 propio de la academia;
3. avisos por el Telegram del VPS.

Solo se hizo la **etapa 1**, en local. No se tocó el VPS, Cloudflare, Supabase, Resend ni DNS, y no se envió ningún correo.

## Qué se hizo

El detalle está en [ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md).

- **Copias de la base**
  - Migración 0006: rol `academy_backup` de solo lectura, con RLS, sin tablas de vida corta.
  - `src/server/backup/`: exportación consistente, sobre cifrado (RSA-4096 OAEP + AES-256-GCM, gzip) y subida a R2 firmada, sin pisar.
  - Scripts: `db:backup` (proceso del servidor, entra en la release), `db:backup-keygen` (en la PC del propietario; se niega a escribir dentro del repo) y `db:restore-drill` (PostgreSQL 17 descartable, 6 controles).
  - Restaurar nunca reenvía correos ni pisa datos: base vacía, mismas migraciones, una transacción.
- **Modo mantenimiento:** `MAINTENANCE_MODE=true` cierra todo el sitio con un 503 neutro, después de Access, y el procesador de correos no envía. Tiene un smoke propio sobre el build, en `check`, en la CI y en el workflow de release.
- **Documentos:**
  - [runbook de publicación y vuelta atrás](../deployment/runbook-release-rollback.md);
  - [copias y restauración](../deployment/backup-restore.md);
  - [operación](../deployment/operations.md): señales, umbrales, responsable, calendario y presupuesto;
  - [informe de gates](../deployment/release-gates-report.md): RL-01 y los 26 controles.
- **Dependencia nueva:** `aws4fetch` 1.0.20 (MIT, sin dependencias), para firmar las subidas a R2.

## Pruebas

| Prueba | Resultado |
|---|---|
| Unitarias (`npm test`) | PASS: 300 (14 nuevas: sobre cifrado, R2 y mantenimiento) |
| Base (`npm run test:db`) | PASS: 117 (7 nuevas: clasificación de tablas, permisos del rol de copias, ida y vuelta completa y rechazos) |
| `smoke:maintenance` sobre el build | PASS: 11 de 11 |
| Ensayo de punta a punta con los comandos reales (base local con 600 filas sintéticas) | PASS: 6 de 6 controles; copia de 28 KB sin texto en claro; ensayo en 11,1 s |
| Proceso de copias desde la release armada (`env -i`, sin configuración) | PASS: arranca con `aws4fetch`, `pg` y `zod` y sale con 2 |
| `npm run check` completo (local, Windows, 2026-12-16) | PASS: lint, secretos, tipos, 300 unitarias, 117 de base, build, artefactos, smoke, smoke de Access, smoke de mantenimiento, 262 E2E (3 omitidas a propósito) y 920 cross de 3 motores (24 omitidas a propósito) |
| Copia real desde el VPS, restauración de staging, ensayo de vuelta atrás y avisos | NOT RUN: etapa 2 |

**Defecto encontrado y corregido en la rama:** el ensayo de restauración creaba la base de prueba en el mismo pedido que los roles, y PostgreSQL no lo permite. Lo detectó el ensayo de punta a punta, no las pruebas de base, que crean sus bases por otro camino. Además, una clave privada sin su frase de paso daba un error críptico de OpenSSL; ahora dice qué falta.

## Etapa 2: lo que pido aprobar (staging)

Cada paso con su vuelta atrás. Nada de esto toca otros sitios.

| # | Operación | Quién | Vuelta atrás |
|---|---|---|---|
| E1 | Generar el par de claves en tu PC, con frase de paso, en la carpeta de operaciones. La frase no pasa por el chat: lo corrés vos en tu terminal, o lo corro yo sin frase y guardás la clave en tu gestor | Vos o yo | Borrar los archivos |
| E2 | Crear el bucket `jonylif-academy-backups` en R2 con reglas de ciclo de vida (`daily/` 7 días y `weekly/` 28 días), y un token con permiso de objetos solo sobre ese bucket. El token lo guardás en la carpeta de operaciones, nunca en el chat | Vos, desde el panel (o yo por la API, si me das un token con ese permiso) | Borrar el bucket y el token |
| E3 | Migración 0006 en la base de staging, y un rol con login para las copias (hereda de `academy_backup`, máximo 2 conexiones) | Yo | El rol se borra; la migración es inocua (solo da lectura) |
| E4 | Release nueva en staging con esta rama (mantenimiento y proceso de copias), por el procedimiento de siempre | Yo | `current` a la anterior |
| E5 | `backup-staging.env` (0640) con la clave pública y R2; unidad `jonylif-academy-backup` (`oneshot`, mismo endurecimiento, CPU al 20 %, 256 MB) y timer diario a las 06:30 UTC | Yo | `systemctl disable --now` y borrar los archivos |
| E6 | Avisos: una unidad que manda a Telegram «academia: <qué falló>» con el bot del VPS, disparada por la falla de las copias y por `ops:status` cada 5 min (al segundo fallo seguido y al recuperarse). Lee el token del bot sin copiarlo | Yo | Deshabilitar las unidades |
| E7 | Ensayos en staging: N → N-1 → N, mantenimiento prendido y apagado, base inaccesible por unos minutos, correo rechazado (clave inválida), y una copia real restaurada con `db:restore-drill`. Todo con tiempos y la línea base de los 24 sitios antes y después | Yo | Cada ensayo vuelve a la configuración copiada |

**Me detengo si** el panel o algún sitio cambia su respuesta, si la carga sube de forma sostenida o si algo se sale de esta lista.

**Tuyo, fuera de la etapa 2:**
- confirmar la renovación del VPS antes del 28/12/2026;
- borrar el proyecto Supabase de `us-west-2`: libera el lugar del de producción en el plan Free.

## Cierre

**Archivos:**
- migración 0006;
- `src/server/backup/` (`tables.ts`, `crypto.ts`, `snapshot.ts`, `storage.ts`) y `src/server/maintenance.ts`;
- `src/proxy.ts` y `src/server/env.ts`;
- `scripts/db-backup.ts`, `db-backup-keygen.ts`, `db-restore-drill.ts` y `smoke-maintenance.ts`, más los cambios en `outbox-worker.ts` y `package-release.ts`;
- `tests/unit/backup.test.ts` y `tests/db/backup.test.ts`;
- los dos workflows, `package.json` y el lockfile;
- los cuatro documentos de `docs/deployment/`, ADR-0021, este informe y el estado del backlog.

**Gates pendientes:**
- RL-02, RL-03 y RL-05: etapa 2;
- RL-06: el propietario;
- RL-04 y RL-08 de producción: etapa 3;
- RL-09: A4;
- visual, accesibilidad (QA-11), compatibilidad (QA-07 físicos), UX (QA-15), curso y legal: ver el [informe de gates](../deployment/release-gates-report.md).

**DEV-16 no está terminado:** sigue EN CURSO hasta las etapas 2 y 3 y la decisión A4.

**Siguiente:** aprobación de la etapa 2.

---

## Etapa 2 (staging), 2026-12-16

**Aprobación:** «aprobado y hacelo todo vos» (E1 a E7). **PRs:** #33 (Worker de entrada y `ops:status` con la captación prendida), #34 (nombre de las copias) y el de esta documentación. **Release en staging:** `82ab4b33d46c`.

### Qué se hizo

| # | Operación | Resultado |
|---|---|---|
| E1 | Par de claves RSA-4096 en la carpeta de operaciones, huella `cf5e8de1c3f30c07`, **sin frase de paso** | Hecho. Pendiente tuyo: guardar la clave privada en tu gestor |
| E2 | Bucket `jonylif-academy-backups` con ciclo de vida, y un **Worker que solo escribe** en vez del token S3: la sesión de Cloudflare no podía crear tokens. Con el Worker, el VPS ni siquiera puede leer las copias ([ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-etapa-2-en-staging)) | Hecho y sondeado desde afuera |
| E3 | Migración 0006 en staging; roles `academy_backup_staging` y `academy_reporting_staging` (2 conexiones cada uno, sin `BYPASSRLS`) | Hecho |
| E4 | Releases `3bfa9a1847bb` y `82ab4b33d46c`, con el procedimiento de siempre: SHA-256, manifiesto con 0 diferencias y escaneo de marcadores con 0 hallazgos | Hecho |
| E5 | `backup.env` y `ops.env` (0640), clave pública, unidad de copias (CPU 20 %, 384 MB) y timer diario a las 06:30 UTC | Hecho. Copia real: 180 filas, 8 KB, 2,0 s |
| E6 | Vigía cada 5 min (sitio, estado operativo y copias) con aviso a Telegram | Hecho y ensayado |
| E7 | Ensayos con tiempos y línea base de los 24 sitios | 7 de 7 en PASS ([runbook §7](../deployment/runbook-release-rollback.md)) |

**Cambio respecto de lo aprobado:** la unidad de copias tiene 384 MB de tope en vez de 256. La copia se arma y se cifra en memoria, y 256 dejaba poco margen para cuando haya datos. El tope de CPU (20 %) quedó igual.

### Defectos encontrados por los ensayos

1. **La primera copia en el VPS falló** porque el control de nombres no aceptaba la hora en mayúsculas. Las pruebas usaban un nombre inventado. La instalación se deshizo sola; se corrigió en el PR #34 con una prueba que lleva el nombre real por todo el camino.
2. **El vigía no veía las alertas del estado operativo:** systemd informa 0 cuando la salida está declarada como aceptable, y borra el identificador de la corrida al terminar. Con la base caída decía «ok». Ahora lee la salida de esa corrida.
   - Durante la corrección te llegó **un aviso falso** («ops:status no pudo correr»), cerrado con su recuperación.
   - **Avisos de Telegram de hoy:** el de prueba de la instalación; el falso y su recuperación; el de la base inaccesible y su recuperación; y el del correo rechazado y su recuperación. Todos son de los ensayos.

### Pruebas

| Prueba | Resultado |
|---|---|
| Unitarias (`npm test`) | PASS: 307 |
| CI `verify` de los PRs #33 y #34 | PASS |
| Workflow de release `82ab4b33d46c` (smokes, mantenimiento y procesos del servidor desde el artefacto) | PASS |
| Copia real y restauración de esa copia (RL-02) | PASS: 6 de 6 controles, 10,2 s ([backup-restore §5](../deployment/backup-restore.md)) |
| N → N-1 → N, mantenimiento, base inaccesible, correo rechazado y avisos (RL-03 y RL-05) | PASS |
| 24 sitios antes y después | PASS: mismos códigos; tiempo medio 1,12 s antes y 1,07 s después |
| `npm run check` completo en esta rama (solo documentación) | NOT RUN: los cambios de código se verificaron en los PRs #33 y #34 |
| Base inaccesible desde la web de staging | NOT RUN: Access no deja llegar a los formularios sin login. El comportamiento está cubierto por las pruebas E2E de DEV-10 |

Staging quedó vacía, con la configuración igual a la de antes. Las dos unidades fallidas que quedaban de la prueba A3 de DEV-15 se limpiaron (`reset-failed`).

## Etapa 3: lo que pido aprobar (producción preparada y cerrada)

Nada se abre al público: producción queda detrás de Access y en mantenimiento, con todos los flags apagados, hasta A4.

| # | Operación | Quién | Vuelta atrás |
|---|---|---|---|
| F0 | Borrar el proyecto Supabase de `us-west-2`, para liberar el lugar | **Vos** | — |
| F1 | Proyecto Supabase Free de producción en São Paulo, en tu cuenta personal; migraciones 0001 a 0006; roles de app, copias y reporte | Yo, con la conexión local | Borrar el proyecto |
| F2 | Clave de Resend propia de producción, solo de envío, en el mismo dominio | Vos desde el panel, o yo si me das acceso | Revocar la clave |
| F3 | Cloudflare: staging pasa a `staging-academia.jonathanlif.com.ar` (DNS, túnel y Access), y `academia.jonathanlif.com.ar` apunta a producción, también detrás de Access, solo para vos | Yo | Volver la configuración del túnel y de Access a la copia |
| F4 | VPS: servicio de producción en su propio puerto, con `MAINTENANCE_MODE=true` y la captación apagada; procesador de correos, copias y vigía propios; token de entrada de producción en el Worker | Yo | `systemctl disable --now` y borrar archivos |
| F5 | Apagar el `robots.txt` gestionado de Cloudflare para el hostname de producción; comprobar `canonical` y sitemap (RL-08) | Yo | Volver a prenderlo |
| F6 | Ensayos en producción cerrada: copia y restauración, mantenimiento y vuelta atrás. Línea base de los 24 sitios antes y después | Yo | Como en la etapa 2 |

**Me detengo si** el panel o algún sitio cambia su respuesta, si la carga sube de forma sostenida o si algo se sale de esta lista.

## Cierre de la etapa 2

**Archivos:**
- PR #33: `workers/backup-intake/worker.js`, `src/server/backup/storage.ts`, `scripts/db-backup.ts` y `scripts/ops-status.ts`, con sus pruebas;
- PR #34: `src/server/backup/storage.ts`, `scripts/db-backup.ts` y las dos pruebas;
- esta rama: ADR-0021 (actualización), `backup-restore.md`, `operations.md`, el runbook, el informe de gates, este informe y el backlog.
- Fuera del repo (carpeta de operaciones): claves, `*.env`, unidades, el vigía, los scripts de instalación y de ensayo, y los registros.

**Gates:**
- RL-02, RL-03 y RL-05: PASS en staging;
- RL-06: tuyo (renovación del VPS y proyecto de `us-west-2`);
- RL-04 y RL-08 de producción: etapa 3;
- RL-09: A4;
- el resto, sin cambios: ver el [informe de gates](../deployment/release-gates-report.md).

**DEV-16 sigue EN CURSO** hasta la etapa 3 y la decisión A4. **Siguiente:** aprobación de la etapa 3 (aprobada ese mismo día: ver abajo).

## Etapa 3: producción preparada y cerrada (2026-12-16)

Aprobada por el propietario («si»). Producción quedó en `academia.jonathanlif.com.ar`: Access solo para el propietario, mantenimiento prendido y captación, entrega, novedades, analítica e indexación apagadas. Decisiones en [ADR-0021, actualización de la etapa 3](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-etapa-3-producción-preparada-y-cerrada).

| # | Resultado |
|---|---|
| F0 | El lugar en Supabase Free se liberó: el proyecto viejo de `us-west-2` ya estaba pausado (no cuenta); el propietario borró otro proyecto suyo que ocupaba el segundo lugar |
| F1 | El propietario creó el proyecto `jonylif-academy-produccion` (`sa-east-1`). Migraciones 0001 a 0006 con la referencia confirmada a mano (PR #36) y tres usuarios con permisos mínimos, comprobados ([backup-restore §6](../deployment/backup-restore.md)) |
| F2 | El propietario creó la clave `academia-produccion` (solo envío). Está en `production.env` y en la carpeta de operaciones; nunca pasó por el chat ni por el repo |
| F3 | Staging en `staging-academia.jonathanlif.com.ar` (Access, túnel y DNS, en ese orden, para no exponerlo nunca). `academia` apunta a `127.0.0.1:3001` con su propia app de Access. Todas las rutas piden login, salvo `robots.txt` (F5) |
| F4 | Servicio `jonylif-academy-production` en `127.0.0.1:3001`, con exposición 3.0 en `systemd-analyze security`, más procesador de correos, copia diaria (06:45 UTC), estado operativo y vigía propios. El token de entrada de producción está en el Worker; cada token escribe solo lo de su entorno. El primer intento de instalación se deshizo solo por un control mal escrito del script; el segundo, PASS |
| F5 | **No se apagó** el `robots.txt` gestionado de Cloudflare: es de toda la zona y cambiaría los otros sitios. `canonical`: correcto en las páginas dinámicas. Apareció el defecto D3 (indexación fijada al armar la release) |
| F6 | Restauración de la copia de producción: 6 de 6 controles en 9,8 s. N → N-1 → N: 2,3 s y 1,9 s. Los 24 sitios con los mismos códigos antes y después; carga entre 0,3 y 0,6 ([runbook §8](../deployment/runbook-release-rollback.md)) |

**Defectos:**
- D3, abierto: `robots.txt`, sitemap y portada se generan al armar la release. Recomendación: generarlas al pedirlas, para que la misma release probada en staging sirva para producción. Va antes de A4.
- El script de instalación tomó el `=` final de una clave base64 como variable vacía y se deshizo solo. Corregido en el script; no quedó nada a medias.
- Riesgo corregido antes de que pasara: el script de actualización de staging podía borrar la release que usa producción. Ahora la respeta.

**Archivos:**
- PR #36: `scripts/lib/migrate.ts`, `scripts/db-migrate.ts` y `tests/unit/migrate.test.ts`.
- Esta rama: ADR-0021 (actualización), `backup-restore.md`, `operations.md`, el runbook, el informe de gates, este informe y el backlog.
- Fuera del repo (carpeta de operaciones, `dev16-etapa3/` y `produccion/`): conexiones, claves, unidades, el vigía de producción, los scripts, los registros y la línea base.

**Pruebas:**
- PASS: unitarias del migrador (6), lint, typecheck y la CI del PR #36; `npm run build`; todos los pasos de la tabla.
- NOT RUN: un envío real desde producción (la captación está apagada hasta A4); el mantenimiento y la base caída en producción (mismo código que en staging, ya ensayado).

**Gates:** RL-02, RL-03 y RL-05 en PASS también en producción cerrada. RL-04 parcial en producción. RL-08 en FAIL para abrir (D3 y la decisión sobre `robots.txt`). RL-06: falta la renovación del VPS. RL-09: A4.

**DEV-16 sigue EN CURSO.** Siguiente: corregir D3 y decidir el `robots.txt` de Cloudflare. La etapa 4 (pedido A4) espera a que cierren los gates de función.

## Defecto D3 corregido (2026-12-16)

Aprobado por el propietario («si»). La indexación se decide al arrancar el servidor: la misma release sirve a staging y a producción. Detalle y límite conocido en [ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-defecto-d3-corregido).

**Archivos:** `src/proxy.ts`, `src/server/site.ts`, `next.config.ts`, `src/app/layout.tsx`, `robots.ts`, `sitemap.ts`, las páginas públicas, `scripts/smoke-indexing.ts`, `package.json` y los dos workflows.

**Pruebas:**
- PASS: `npm run check` completo: lint, secretos, tipos, 308 unitarias, 117 de base, build, artefactos, los cuatro smokes (indexación nueva: 13 de 13; contra el código anterior, 5 fallas) y E2E (262 en Chromium y 920 en Firefox, WebKit y móvil).
- Una primera versión armaba también la ficha de recursos al pedirla: la E2E de WebKit falló de forma reproducible en el 404 de recursos (5 de 6) y la ficha volvió a armarse de antemano.

**Staging (2026-12-16):** release `0253e5898df3` (workflow manual, run 49927030042), con los cuatro smokes sobre el artefacto exacto, incluido el de indexación. Verificada en local: SHA-256, 2.349 archivos sin diferencias con el manifiesto, 53 marcadores del catálogo privado sin hallazgos y procesos idénticos a git.
- Publicada **solo en staging**: arrancó en 1 s con 403 sin credencial. Página, curso y `robots.txt` responden con `X-Robots-Tag: noindex, nofollow`, que ahora pone el proxy.
- Producción sigue en `82ab4b33d46c`, sin reiniciar. El script respetó su release. Se borró `3bfa9a1847bb`, la anterior de staging; su paquete sigue en la carpeta de operaciones.
- Los 24 sitios, con los mismos códigos antes y después; carga 0,7.
- Observación: cada reinicio deja en el registro «Failed with result 'exit-code'», porque Node sale con 143 al recibir la señal de parada. Ya pasaba antes; se puede silenciar con `SuccessExitStatus=143`.

Producción pasa a esta release solo con una aprobación propia.

## Decisión sobre el `robots.txt` de Cloudflare (2026-12-16)

El propietario decidió dejar prendido el `robots.txt` gestionado de Cloudflare en toda la zona y revisarlo el día de abrir ([ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-robotstxt-gestionado-de-cloudflare)). No se tocó nada en Cloudflare.

**DEV-16 sigue EN CURSO** solo por la etapa 4: el pedido A4, que espera los gates de función (visual, curso, legal, lector de pantalla, dispositivos y usuarios), la renovación del VPS y la clave privada guardada.
