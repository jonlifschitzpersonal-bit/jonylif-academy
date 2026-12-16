# Resultado DEV-16, etapa 1: copias, restauración, vuelta atrás, operación y gates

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
