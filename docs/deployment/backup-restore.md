# Copias y restauración de la base (DEV-16, RL-02)

**Decisión:** [ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md). **Fecha:** 2026-12-16.

**Estado:** etapa 1 (local) hecha y probada con datos sintéticos. La copia programada en el VPS, el bucket de R2 y la restauración de una copia real de staging son la etapa 2 y necesitan aprobación.

## 1. Qué se copia y qué no

| Activo | Copia | Cómo se recupera |
|---|---|---|
| Datos de la academia (12 tablas: contactos, intenciones, verificaciones, consentimientos, preferencias, accesos, sesiones, cola de correos, credenciales de baja, atribución y analítica) | `db:backup`: diaria y antes de cada migración, cifrada, en R2 | `db:restore-drill` en una base descartable; para producción, [runbook §5](runbook-release-rollback.md) |
| Límites de frecuencia e idempotencia | No se copian (vida corta) | Se regeneran solas |
| Esquema, roles y permisos | Migraciones del repo (`db/migrations`) | Se aplican desde el commit de la copia |
| App | Release del workflow: commit, lockfile, SHA-256 y manifiesto. Quedan la actual y la anterior en el VPS, y los paquetes en la carpeta de operaciones local | `current` a la anterior |
| Configuración (`*.env`, unidades, túnel) | Copia `*.antes-<cambio>` en el VPS antes de cada cambio, y copia del túnel en la carpeta de operaciones | Volver a la copia y reiniciar |
| Archivos de R00 | NA: R00 sigue en borrador y no hay archivos protegidos publicados | Se define en DEV-17 |
| Secretos | Inventario de **referencias** (qué clave existe, dónde vive y cómo rotarla), sin valores | Rotar en el proveedor y reescribir el env |

## 2. Cómo se usa

**Una sola vez, en la PC del propietario** (la clave privada no sale de ahí):
```
BACKUP_KEY_PASSPHRASE=... npm run db:backup-keygen -- D:\Escritorio\jonylif-academy-ops\backup-keys
```
Deja `academy-backup-<huella>.pub.pem`, que va al VPS, y `academy-backup-<huella>.key.pem`, que se guarda también en el gestor de contraseñas junto con la frase de paso. Si la carpeta está dentro del repo, se niega.

**En el VPS** (timer diario, etapa 2): `db:backup` con estas variables:
- `BACKUP_DATABASE_URL`: rol con login que hereda de `academy_backup`;
- `DATABASE_CA_FILE`;
- `BACKUP_PUBLIC_KEY_FILE`;
- `BACKUP_R2_ENDPOINT`, `BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID` y `BACKUP_R2_SECRET_ACCESS_KEY`.

Imprime una línea `backup.run` con entorno, versión del esquema, huella de la clave, filas, bytes, destinos y duración. Códigos: 0 hecha, 1 falló, 2 sin configuración.

**Ensayo de restauración** (en la PC del propietario, con una copia bajada de R2):
```
BACKUP_PRIVATE_KEY_FILE=...key.pem BACKUP_KEY_PASSPHRASE=... npm run db:restore-drill -- <copia.jlab>
```
Levanta un PostgreSQL 17 descartable, aplica las migraciones hasta la versión de la copia, restaura, controla y borra todo. Sale con 1 si un control falla.

## 3. Pruebas (etapa 1)

| Prueba | Resultado |
|---|---|
| Unitarias del sobre cifrado: ida y vuelta, IV y clave nuevos por copia, contenido alterado, encabezado alterado, otra clave, frase de paso, clave débil, metadatos | PASS (14 pruebas en `tests/unit/backup.test.ts`, con R2 y mantenimiento) |
| R2: configuración incompleta o inválida, diaria y semanal, firma SigV4 sin exponer la clave, `If-None-Match: *`, error sin cuerpo | PASS (con un `fetch` falso, sin red) |
| Base: toda tabla clasificada; el rol de copias lee solo lo que se copia, no escribe y no elude RLS | PASS (`tests/db/backup.test.ts`) |
| Base, ida y vuelta: copia, cifrado, descifrado y restauración en una base vacía, con los mismos datos tabla por tabla | PASS. 2 intenciones revocadas, 1 baja de novedades y 1 retiro de consentimiento preservados; el correo pendiente queda cancelado y sin contenido; secuencias y trigger bien |
| Base: no restaura encima de datos ni sobre otra versión del esquema; si falla, no deja nada a medias | PASS |
| **Ensayo local de punta a punta con los comandos reales** (2026-12-16): base local con 600 filas sintéticas → `db:backup-keygen` con frase de paso → `db:backup` → `db:restore-drill` | **PASS**: 6 de 6 controles. Copia de 28 KB sin texto en claro (0 coincidencias del dominio de prueba). Copia en 0,1 s; restauración en 0,08 s; ensayo completo en 11,1 s, casi todo el arranque de PostgreSQL. Sin la frase de paso, o con otra, falla con un mensaje claro |
| Copia diaria desde el VPS a R2, y restauración de una copia real de staging | NOT RUN: etapa 2 |

Los tiempos son de una base chica y no prueban el RTO con volumen real. Se vuelven a medir con la copia de staging y en cada ensayo periódico.

## 4. Ensayo periódico

- Mensual, y siempre antes de abrir una función con datos: bajar la última copia diaria, correr `db:restore-drill` y anotar fecha, huella, filas, tiempos y resultado.
- Si el ensayo falla o no se hizo en los últimos 30 días, no se publica una versión con migraciones (runbook §3, paso 2).
- La copia que se baja para el ensayo se borra al terminarlo: los contactos no quedan copiados en la PC.
