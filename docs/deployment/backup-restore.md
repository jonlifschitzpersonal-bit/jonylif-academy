# Copias y restauración de la base (DEV-16, RL-02)

**Decisión:** [ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md). **Fecha:** 2026-12-16.

**Estado:** etapa 1 (local) y etapa 2 (staging) hechas. Desde el 2026-12-16 staging se copia todos los días a R2, y una copia hecha por el VPS se restauró con 6 de 6 controles en PASS (§5). Producción, cerrada, se copia desde la etapa 3 (§6).

## 1. Qué se copia y qué no

| Activo | Copia | Cómo se recupera |
|---|---|---|
| Datos de la academia (12 tablas: contactos, intenciones, verificaciones, consentimientos, preferencias, accesos, sesiones, cola de correos, credenciales de baja, atribución y analítica) | `db:backup`: diaria y antes de cada migración, cifrada, en R2 | `db:restore-drill` en una base descartable; para producción, [runbook §5](runbook-release-rollback.md) |
| Límites de frecuencia e idempotencia | No se copian (vida corta) | Se regeneran solas |
| Esquema, roles y permisos | Migraciones del repo (`db/migrations`) | Se aplican desde el commit de la copia |
| App | Release del workflow: commit, lockfile, SHA-256 y manifiesto. Quedan la actual y la anterior en el VPS, y los paquetes en la carpeta de operaciones local | `current` a la anterior |
| Configuración (`*.env`, unidades, túnel) | Copia `*.antes-<cambio>` en el VPS antes de cada cambio, y copia del túnel en la carpeta de operaciones | Volver a la copia y reiniciar |
| Archivos de recursos (R00 y kits, DEV-17) | No se copian desde el VPS: no son datos. Cada archivo aprobado vive en la carpeta privada de recursos (fuera del repo) y su SHA-256 está en `approvals.json`. Hoy está R03 1.0.0, en staging y en producción | Volver a copiar el archivo aprobado a `DELIVERY_FILES_DIR` y comprobar el SHA-256 ([runbook de recursos](recursos-runbook.md)) |
| Secretos | Inventario de **referencias** (qué clave existe, dónde vive y cómo rotarla), sin valores | Rotar en el proveedor y reescribir el env |

## 2. Cómo se usa

**Una sola vez, en la PC del propietario** (la clave privada no sale de ahí):
```
BACKUP_KEY_PASSPHRASE=... npm run db:backup-keygen -- D:\Escritorio\jonylif-academy-ops\backup-keys
```
Deja `academy-backup-<huella>.pub.pem`, que va al VPS, y `academy-backup-<huella>.key.pem`, que se guarda también en el gestor de contraseñas junto con la frase de paso. Si la carpeta está dentro del repo, se niega.

**En el VPS** (unidad `jonylif-academy-backup`, timer diario a las 06:30 UTC con hasta 10 min de demora al azar): `db:backup` con `/etc/jonylif-academy/backup.env` (0640), que tiene estas variables:
- `BACKUP_DATABASE_URL`: rol con login que hereda de `academy_backup`;
- `DATABASE_CA_FILE`;
- `BACKUP_PUBLIC_KEY_FILE`;
- `BACKUP_INTAKE_URL` y `BACKUP_INTAKE_TOKEN`: el Worker que solo escribe en R2 y el token del entorno ([ADR-0021, actualización](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-etapa-2-en-staging)). En vez del Worker, o además, `BACKUP_LOCAL_DIR` deja la copia en una carpeta (pruebas locales).

Imprime una línea `backup.run` con entorno, versión del esquema, huella de la clave, filas, bytes, destinos y duración. Códigos: 0 hecha, 1 falló, 2 sin configuración.

**Ensayo de restauración** (en la PC del propietario, con una copia bajada de R2 con su cuenta de Cloudflare; el VPS no puede leerlas):
```
BACKUP_PRIVATE_KEY_FILE=...key.pem BACKUP_KEY_PASSPHRASE=... npm run db:restore-drill -- <copia.jlab>
```
Levanta un PostgreSQL 17 descartable, aplica las migraciones hasta la versión de la copia, restaura, controla y borra todo. Sale con 1 si un control falla.

## 3. Pruebas (etapa 1)

| Prueba | Resultado |
|---|---|
| Unitarias del sobre cifrado: ida y vuelta, IV y clave nuevos por copia, contenido alterado, encabezado alterado, otra clave, frase de paso, clave débil, metadatos | PASS (14 pruebas en `tests/unit/backup.test.ts`, con R2 y mantenimiento) |
| Subida (etapa 2, reemplaza a la de SigV4): configuración incompleta o inválida, diaria y semanal, nombre real de punta a punta, token sin exponer, solo 201 cuenta como hecha | PASS (con un `fetch` falso, sin red) |
| Worker de entrada: método, nombre, token por entorno, producción con token de staging, objeto existente, tamaño, sobre `JLAB1`, configuración rota | PASS (7 pruebas en `tests/unit/backup-intake.test.ts`) y sondeos reales: GET 405, ruta mala 404, token malo 401, contenido que no es copia 415 |
| Base: toda tabla clasificada; el rol de copias lee solo lo que se copia, no escribe y no elude RLS | PASS (`tests/db/backup.test.ts`) |
| Base, ida y vuelta: copia, cifrado, descifrado y restauración en una base vacía, con los mismos datos tabla por tabla | PASS. 2 intenciones revocadas, 1 baja de novedades y 1 retiro de consentimiento preservados; el correo pendiente queda cancelado y sin contenido; secuencias y trigger bien |
| Base: no restaura encima de datos ni sobre otra versión del esquema; si falla, no deja nada a medias | PASS |
| **Ensayo local de punta a punta con los comandos reales** (2026-12-16): base local con 600 filas sintéticas → `db:backup-keygen` con frase de paso → `db:backup` → `db:restore-drill` | **PASS**: 6 de 6 controles. Copia de 28 KB sin texto en claro (0 coincidencias del dominio de prueba). Copia en 0,1 s; restauración en 0,08 s; ensayo completo en 11,1 s, casi todo el arranque de PostgreSQL. Sin la frase de paso, o con otra, falla con un mensaje claro |
| Copia diaria desde el VPS a R2, y restauración de una copia real de staging | PASS: §5 |

Los tiempos son de una base chica y no prueban el RTO con volumen real. Se vuelven a medir con la copia de staging y en cada ensayo periódico.

## 4. Ensayo periódico

- Mensual, y siempre antes de abrir una función con datos: bajar la última copia diaria, correr `db:restore-drill` y anotar fecha, huella, filas, tiempos y resultado.
- Si el ensayo falla o no se hizo en los últimos 30 días, no se publica una versión con migraciones (runbook §3, paso 2).
- La copia que se baja para el ensayo se borra al terminarlo: los contactos no quedan copiados en la PC.

## 5. Etapa 2 en staging (2026-12-16)

| Paso | Resultado |
|---|---|
| Migración 0006 en la base de staging y rol `academy_backup_staging` (hereda de `academy_backup`, 2 conexiones, `statement_timeout` de 120 s) | PASS |
| Bucket `jonylif-academy-backups` con ciclo de vida: `daily/` 7 días, `weekly/` 28 días y subidas incompletas 1 día | PASS |
| Datos sintéticos en staging: 40 contactos `@example.test`, 5 intenciones revocadas, 5 bajas de novedades y 5 retiros de consentimiento (180 filas) | Sembrados y borrados al terminar; staging quedó vacía |
| Copia desde el VPS con la unidad real | PASS: 180 filas, 8.077 bytes, destino `r2:daily`, 2,0 s. Unidad con exposición 3.0 («OK») en `systemd-analyze security` |
| Bajada de R2 con la cuenta del propietario y comparación de SHA-256 | PASS: igual byte a byte |
| `db:restore-drill` con esa copia | **PASS: 6 de 6 controles.** 5 revocadas, 5 bajas y 5 retiros preservados. Descifrado 12 ms, PostgreSQL 9,4 s, migraciones 0,2 s, restauración 66 ms; total 10,2 s |

La copia del ensayo, con datos sintéticos, sigue en `daily/` hasta que la borre el ciclo de vida (7 días). La bajada para el ensayo se borró de la PC al terminar.

**Primer intento fallido:** la primera copia en el VPS falló con «Nombre de copia inválido». La instalación se deshizo sola y el VPS quedó como antes. Se corrigió en el PR #34, se publicó la release `82ab4b33d46c` y se repitió todo.

**RTO medido:** con una base chica, restaurar lleva unos 10 segundos, casi todo el arranque de PostgreSQL. Bajar la copia y preparar la máquina llevan minutos. No prueba el objetivo de 4 horas con volumen real: se vuelve a medir en cada ensayo mensual.

## 6. Etapa 3 en producción cerrada (2026-12-16)

| Paso | Resultado |
|---|---|
| Migraciones 0001 a 0006 en la base de producción, con `MIGRATION_TARGET=production` y la referencia del proyecto confirmada a mano (`MIGRATION_CONFIRM_REF`, PR #36) | PASS: 6 aplicadas; 14 tablas, todas con RLS |
| Usuarios `academy_production` (app, 10 conexiones, 10 s), `academy_backup_production` y `academy_reporting_production` (2 conexiones) | PASS: ninguno es superusuario ni salta RLS. La app no crea tablas, no lee `auth.users`, no borra contactos ni cambia emails; el de copias no escribe |
| Token de entrada propio de producción en el Worker | PASS: cada token escribe solo los nombres de su entorno (probado en los cuatro cruces, con un contenido que no es copia: 415 o 401, nada guardado) |
| Copia desde el VPS (`jonylif-academy-production-backup`, diaria a las 06:45 UTC) | PASS: 0 filas, 1.531 bytes, `r2:daily`, 1,7 s |
| Bajada de R2 y `db:restore-drill` | **PASS: 6 de 6 controles.** Descifrado 12 ms, PostgreSQL 9,2 s, migraciones 0,2 s, restauración 0,2 s; total 9,8 s. La bajada se borró al terminar |

Producción usa el mismo par de claves que staging (`cf5e8de1c3f30c07`): una sola clave privada que guardar, fuera del VPS. La rotación está en el calendario de [operations §4](operations.md).
