# DEV-15 — Plan de staging privado (fase A0, local)

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-15-plan-staging`. **Fuente:** S05_P05 §3–7 y §12; S05_P01 V3 §7, §11.1–11.3 y §13.

**Estado:** plan local. No se accedió al VPS, no se creó ningún proyecto externo, no se tocó DNS ni se envió ningún correo. Cada fase siguiente necesita una aprobación explícita y propia (P05 §3): SSH disponible no es permiso de escritura, y staging no autoriza producción.

## 1. Candidata (ST-01)

| Dato | Valor |
|---|---|
| Commit | `bdd5005` (`main`, merge de DEV-14) |
| `package-lock.json` (SHA-256) | `81fa7b5e…184ea1ae6` |
| Node / npm | 24.24.0 (`.nvmrc`) / 11.21.3 |
| Resultados previos | P01B (DEV-02/03), P02 (DEV-04 a 07), P03 (DEV-08 a 12) y P04 (DEV-13) en HECHO; DEV-14 en revisión |
| `npm ci && npm run check` sobre `bdd5005` (local, Windows) | lint, secretos, tipos, 266 unitarias, 110 de base, build, artefactos, smoke y 252 E2E: PASS. Cross: 879 PASS, 24 omitidas a propósito y **1 FAIL** por tiempo agotado: «estado hover» en WebKit sobre `/curso/claude-code`, 32,3 s contra 30 s (WebKit tarda de 22 a 32 s en esa prueba). No es contraste. Corregido con `test.slow()` sin cambiar lo que comprueba: 36/36 PASS en 3 motores × 3 repeticiones |
| Defecto encontrado | La CI de `main` falló tras el merge de DEV-14: el historial de consentimientos podía quedar fuera de orden en una carrera confirmación/baja (DEV-12). Corregido en PR #14 (migración 0004, ADR-0017). **La candidata para staging es `main` con PR #14 mergeado**, no `bdd5005` |

Flags de la candidata, todos apagados por defecto: captación, entrega de R00, novedades, analítica e indexación. Catálogo público vacío. Esa es la configuración con la que llegaría a staging hasta que se aprueben las pruebas con base y correo fake (§5).

## 2. Fases y qué aprueba cada una

| Fase | Qué incluye | Qué necesito del propietario | Estado |
|---|---|---|---|
| A0 local | Este plan, verificación de la candidata y empaquetado local | Nada más (ya pedido: «seguí con DEV-15») | EN CURSO |
| A1 diagnóstico | SSH **de solo lectura**, comandos de §3, informe saneado | Ver §3.1 | ESPERA APROBACIÓN |
| A2 staging | Usuario de servicio, runtime, plantilla Hestia propia, unidad o Compose, backups previos | Plan exacto que sale de A1, ventana y rollback | No empieza sin A1 |
| A3 integraciones | Base aislada de staging (Supabase u otra), dominio/subdominio de staging, acceso autenticado | Autorización por servicio | No empieza sin A2 |

Producción (A4) y recursos (A5) son DEV-16 y DEV-17.

## 3. A1 — Diagnóstico SSH de solo lectura

### 3.1. Lo que necesito para empezar
1. **Alias SSH** del acceso existente (el nombre en tu `~/.ssh/config`), no la IP ni la clave. No busco ni leo claves.
2. **Usuario**: el de menor privilegio que tengas. Si es `root` o tiene `sudo`, lo uso solo para los comandos marcados `[sudo]` en §3.3, y sin `sudo` si no hace falta.
3. **Huella del host**: la confirmo contra la consola de Hostinger (`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` desde la consola web) antes del primer comando, si mi `known_hosts` no la tiene. Nunca uso `StrictHostKeyChecking=no`.
4. **Acceso alternativo**: confirmar que la consola web de Hostinger funciona, por si se pierde SSH (no la uso; es la red de seguridad).
5. **Dónde guardar el inventario crudo**: propongo `D:\Escritorio\jonylif-academy-ops\` (fuera del repo y de OneDrive/sincronizaciones). El repo es público (ADR-0004): en él solo entra el informe **saneado**.
6. **Ventana**: el diagnóstico son comandos livianos (sin stress test ni escaneos), de unos 20 minutos. Cualquier hora sirve salvo que prefieras otra.

### 3.2. Cómo lo corro
- `ssh -o BatchMode=yes <alias> '<comando>'`, un comando por vez, para que cada uno quede registrado y sin sesión interactiva. `BatchMode` hace que falle en vez de pedir contraseña o aceptar una huella nueva.
- Nada que escriba: sin `apt update` (aunque solo refresque índices), sin instalar, sin reiniciar, sin `docker run`, sin tocar archivos. Las salidas largas se recortan en el servidor (`head`, `grep`) para no traer de más.
- **No** se leen ni se traen: `.env`, `/etc/hestia` completo, claves TLS, tokens de cloudflared, logs de acceso de sitios ajenos, historial de shell, `env`/`printenv`, `docker inspect` ni `nginx -T` completo (vuelca la configuración de todos los sitios).
- Si un comando falla por permisos, no busco otra credencial: lo anoto como BLOCKED.

### 3.3. Comandos (P05 §4)

**1. Identidad, sistema y runtime**
`hostnamectl --static`, `cat /etc/os-release`, `uname -mr`, `uptime`, `id`, `/usr/local/hestia/bin/v-list-sys-info plain` [sudo], `nginx -v`, `apache2 -v`, `command -v node docker podman`, `node --version`, `docker --version`, `docker compose version` (si existen), `apt list --upgradable 2>/dev/null | wc -l` (cuenta, no actualiza), `ls /etc/apt/sources.list.d/`, `getent passwd | awk -F: '$3>=1000 {print $1, $7}'` (solo nombres y shell).

**2. Capacidad**
`nproc`, `free -h`, `swapon --show`, `df -h -x tmpfs -x devtmpfs`, `df -i -x tmpfs -x devtmpfs`, `cat /proc/loadavg`, `journalctl -k --since -7d --no-pager | grep -ci 'out of memory'` [sudo], `last -x reboot | head -5`, `du -sh /var/log` [sudo], `journalctl --disk-usage`, `ls /var/log/sysstat 2>/dev/null` (si no hay historial de 7 días, se informa «desconocido»).

**3. Servicios, puertos y red**
`systemctl list-units --type=service --state=running --no-pager --plain`, `ss -tulpn` [sudo para ver procesos], `ip -br addr`, `/usr/local/hestia/bin/v-list-firewall plain` [sudo], `ufw status` [sudo], `nft list ruleset | grep -c rule` [sudo] (cuenta, no vuelca), `ss -tlnp | grep -E ':(3000|3001|3100|4000)\b'` (puertos candidatos).

**4. Sitios, proxy y túnel**
`/usr/local/hestia/bin/v-list-users plain` [sudo], `v-list-web-domains <usuario> plain` por usuario [sudo] (dominio, plantilla, proxy, SSL), `ls /usr/local/hestia/data/templates/web/nginx/` (plantillas originales y personalizadas), `grep -rhoE 'proxy_pass [^;]+' /etc/nginx/conf.d/domains/ | sort | uniq -c` [sudo] (a qué backend apunta cada vhost, sin el resto), `systemctl status cloudflared --no-pager | head -5`, `ls /etc/cloudflared/` [sudo] y, del `config.yml`, solo las claves `hostname`/`service` de `ingress` (nunca `credentials-file` ni token).

**5. Backups**
`/usr/local/hestia/bin/v-list-sys-config plain | grep -i backup` [sudo], `v-list-user-backups <usuario> plain` [sudo] (fecha y tamaño del último), `ls -la /backup | tail -5` [sudo], `crontab -l` y `ls /etc/cron.d/` (qué tareas existen, sin contenido de scripts ajenos). Backups de Hostinger (snapshots del panel): los confirmás vos desde el panel; no los disparo.

**6. Repositorio y artefacto** (local, no remoto): commit de la candidata, lockfile, Node compatible con la arquitectura del VPS, y que no haya secretos ni borradores en el artefacto (`check:artifacts`, `check:secrets`).

### 3.4. Qué entrego al cerrar A1
- `docs/deployment/diagnostico-vps.md`, saneado: dominios de terceros como «sitio A, B…», sin IP ni nombres de clientes; observaciones fechadas; separación entre evidencia, hipótesis y desconocidos; baseline de servicios para comparar antes y después.
- `docs/decisions/ADR-0018-runtime-hostinger.md` (propuesta): Node 24 + systemd frente a Docker Compose, con la evidencia del host. Punto de partida de P05 §5: Node/systemd primero si evita cambios globales.
- Plan exacto de A2: cada operación con su reversión, puerto de loopback elegido, presupuesto de CPU/RAM/disco y criterio para detenerse.
- Y me detengo hasta la aprobación de A2.

### 3.5. Me detengo si
- la huella del host no coincide o el alias apunta a otro host;
- SSH pide contraseña o falla (no pruebo otras credenciales);
- veo señales de presión (carga sostenida, disco > 80 %, OOM recientes): lo informo antes de seguir;
- un comando muestra un secreto por accidente: corto, no lo guardo y lo informo para rotarlo.

## 4. Empaquetado (local, ya en A0)
Se arma antes del diagnóstico porque no depende del runtime: sirve igual para systemd y para Docker.

- Next.js en modo `standalone` (servidor mínimo con `node server.js`), más `.next/static` y `public/`.
- El procesador del outbox y `ops:status` corren en el VPS con timers: el artefacto incluye también `scripts/` del worker y su código de servidor, con las dependencias de producción.
- Manifiesto con commit, versión de Node, arquitectura, lista de archivos y SHA-256 de cada uno, más configuración de build (`APP_ENV`, flags de build). Sin `.env`, sin mapas de fuente, sin fixtures, sin QA ni catálogo interno: `check:artifacts` se extiende al artefacto.
- **Build en Linux**: esta máquina es Windows, sin WSL ni Docker. No se puede copiar `node_modules` de Windows (P05 §5). Opciones en §6, decisión 2.
- Antes de transferir nada: arranque del artefacto exacto en local y smoke.

## 5. Staging que se propone (A2/A3, a confirmar con el diagnóstico)

| Elemento | Propuesta |
|---|---|
| Acceso | Primero solo por túnel SSH a `127.0.0.1:<puerto>`, sin DNS. Si hace falta URL para QA humana: subdominio con autenticación real (HTTP Basic sobre TLS en el vhost propio, o Cloudflare Access con validación en origen), además de noindex |
| Runtime | Usuario de servicio sin shell, directorio propio, escucha en loopback, límites de CPU/RAM (presupuesto inicial 1 vCPU / 1 GB) |
| Base | Proyecto aislado de staging con datos sintéticos. Las comprobaciones propias de Supabase pendientes desde DEV-08 (Data API, advisors, restauración) se hacen ahí |
| Migraciones | Hoy `db:migrate` rechaza hosts no locales (ADR-0010). Se habilita para staging con credencial propia en un cambio aparte, con su ADR |
| Correo | `EMAIL_MODE=fake`. Resend real solo con A3 y direcciones propias |
| Archivos de R00 | `STORAGE_MODE=disabled` (R00 sigue en borrador) |
| Analítica, novedades, indexación | Apagadas. Analítica en staging solo después, con un build propio |
| IP de cliente | `TRUSTED_IP_HEADER` = la cabecera que escriba el Nginx propio, nunca `X-Forwarded-For` del cliente |

## 6. Decisiones que necesito

1. **Aprobación de A1** con los datos de §3.1 (alias, usuario, dónde guardo el inventario crudo).
2. **Dónde se construye el artefacto Linux.** Recomiendo (a): 
   - (a) un workflow de GitHub Actions **manual** (`workflow_dispatch`) en `ubuntu-24.04` que construye, verifica y sube el artefacto con 1 día de retención; lo bajo, verifico hashes y lo transfiero. Sin secretos y sin desplegar. Como el repo es público, cualquiera con cuenta de GitHub puede bajar ese artefacto durante ese día: contiene solo código que ya es público y el catálogo vacío;
   - (b) el mismo workflow, pero pasando el repo a privado (ADR-0004 lo contempla sin cambiar código);
   - (c) instalar WSL en esta máquina y construir local.
3. **Base de staging**: proyecto Supabase Free de staging (si la cuenta tiene cupo de proyectos gratuitos) o PostgreSQL de prueba aislado. Se decide en A3; lo adelanto porque sin base no hay prueba de captación en staging.
4. **DEV-14**: sigue «en revisión». Si lo das por aprobado, lo paso a HECHO con QA-07 (físicos), QA-11 y QA-15 como gates abiertos.

## 7. Matriz ST al cierre de A0

| ID | Estado | Nota |
|---|---|---|
| ST-01 | PASS con 2 correcciones | Candidata identificada. Pendiente: mergear PR #14 y esta rama, y repetir `check` sobre ese `main` |
| ST-02 | BLOCKED | Espera aprobación A1 |
| ST-03 a ST-12 | NOT RUN | Dependen de A1/A2/A3 |
