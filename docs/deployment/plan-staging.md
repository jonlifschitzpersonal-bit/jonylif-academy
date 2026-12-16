# DEV-15 — Plan de staging privado (fase A0, local)

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-15-plan-staging`. **Fuente:** S05_P05 §3–7 y §12; S05_P01 V3 §7, §11.1–11.3 y §13.

**Estado:** plan local. No se accedió al VPS, no se creó ningún proyecto externo, no se tocó DNS ni se envió ningún correo. Cada fase siguiente necesita una aprobación explícita y propia (P05 §3): SSH disponible no es permiso de escritura, y staging no autoriza producción.

> **Nota 2026-12-16 (DEV-16, etapa 3):** staging se mudó a `staging-academia.jonathanlif.com.ar`. Desde entonces, `academia.jonathanlif.com.ar` es producción, cerrada. Ver el [runbook §2](runbook-release-rollback.md).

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
| A1 diagnóstico | SSH **de solo lectura**, comandos de §3, informe saneado | Aprobado el 2026-12-15 | HECHO: [diagnóstico](diagnostico-vps.md), [ADR-0018](../decisions/ADR-0018-runtime-hostinger.md) |
| A2 staging | Operaciones de §8 | Aprobado el 2026-12-16 | HECHO (§9); el propietario entró con su login |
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

> **Actualización 2026-12-15:** la 1 quedó aprobada y hecha (A1). Las demás siguen abiertas; se suman las de §8.

1. **Aprobación de A1** con los datos de §3.1 (alias, usuario, dónde guardo el inventario crudo).
2. **Dónde se construye el artefacto Linux.** Recomiendo (a): 
   - (a) un workflow de GitHub Actions **manual** (`workflow_dispatch`) en `ubuntu-24.04` que construye, verifica y sube el artefacto con 1 día de retención; lo bajo, verifico hashes y lo transfiero. Sin secretos y sin desplegar. Como el repo es público, cualquiera con cuenta de GitHub puede bajar ese artefacto durante ese día: contiene solo código que ya es público y el catálogo vacío;
   - (b) el mismo workflow, pero pasando el repo a privado (ADR-0004 lo contempla sin cambiar código);
   - (c) instalar WSL en esta máquina y construir local.
3. **Base de staging**: proyecto Supabase Free de staging (si la cuenta tiene cupo de proyectos gratuitos) o PostgreSQL de prueba aislado. Se decide en A3; lo adelanto porque sin base no hay prueba de captación en staging.
4. **DEV-14**: sigue «en revisión». Si lo das por aprobado, lo paso a HECHO con QA-07 (físicos), QA-11 y QA-15 como gates abiertos.

## 7. Matriz ST (actualizada al cierre, 2026-12-16)

| ID | Estado | Nota |
|---|---|---|
| ST-01 | PASS con 2 correcciones | Candidata identificada. PR #14 y las ramas de DEV-15 mergeadas; la CI de `main` pasa en cada merge (último: `814c021`): lint, tipos, unitarias, base, build, artefactos, smoke, smoke de Access y E2E. La pasada cross de 3 motores se corrió en local sobre la candidata (§1) |
| ST-02 | PASS | [Diagnóstico](diagnostico-vps.md) de solo lectura; host y permisos verificados; inventario crudo fuera del repo |
| ST-03 | PASS | ADR-0018 aprobado por el propietario junto con A2 (2026-12-16), antes de cualquier cambio: runtime, recursos, red, costo (USD 0) y rollback |
| ST-04 | PASS con observación | La copia a R2 del día terminó con `rc=0` y la línea base quedó registrada antes del cambio. El snapshot de Hostinger no fue confirmado por el propietario |
| ST-05 | PASS | Release del workflow, con SHA-256, hashes del manifiesto y escaneo con 53 marcadores en local. Los hashes se volvieron a verificar en el VPS |
| ST-06 | PASS | Usuario de sistema sin shell; solo escucha en `127.0.0.1:3000` (sin IPv6); límites de systemd activos; exposición de `systemd-analyze security`: 3.0. Otro usuario local recibe 403 |
| ST-07 | PASS | Hestia, nginx y Apache sin tocar. Los 24 sitios responden el mismo código antes y después. El panel sigue detrás de Access |
| ST-08 | PASS | Access en el borde: las 4 rutas probadas, incluidas API y estáticos, redirigen al login. En el origen, 403 sin credencial o con una falsa, con `noindex` y `no-store`. El propietario entró con su login y vio el sitio (2026-12-16) |
| ST-09 | PASS | A2: sin base, correo `fake`, todo apagado. A3 (2026-12-16): base propia de staging, claves de captación generadas en el VPS solo para staging, correo `fake`; entregas, novedades, analítica e indexación siguen apagadas (§10) |
| ST-10 | PASS | Proyecto Supabase Free propio de staging (organización personal del propietario, `sa-east-1`), separado de producción y de cualquier cliente. TLS verificado contra la raíz de Supabase. Rol de la app con privilegios mínimos (§10) |
| ST-11 | PASS | SSL `strict`; un solo CNAME proxied al túnel; las rutas del Worker no lo atrapan; reversión documentada. Comprobado desde fuera (§12): HTTP→HTTPS con 301, HSTS de 180 días con subdominios, TLS 1.3, TLS 1.0 y 1.1 rechazados, y toda ruta de la app (páginas, API, estáticos, sitemap) va al login de Access con `no-store` |
| ST-12 | PASS | Alta en la lista de espera con login: guarda contacto, intención, verificación, consentimiento y correo en cola; el procesador lo da por enviado con `fake` (§10). Con Resend (§11): correo real entregado en la bandeja principal, SPF/DKIM/DMARC PASS y confirmación por el botón: **PASS**. Baja con correo real y entrega de R00: NA en staging, porque sus funciones están apagadas (novedades y R00 en borrador); se prueban al prenderlas |

## 8. A2 — Operaciones exactas propuestas (cada una con su reversión)

Tras A1, el §5 se concreta así: entrada por **Cloudflare Tunnel + Access** en vez de un vhost de Hestia (ADR-0018). Nada de esto se ejecuta sin aprobación.

**Antes, en local (no necesita el VPS):** aprobado por el propietario el 2026-12-15. **L1 a L4 hechos** (PR #15 y #16):
- **Primera corrida del workflow** (2026-12-16): falló en `check:artifacts`, porque el rastreo de Next copiaba `src/`, `scripts/` y `db/` al standalone. No se armó ni subió nada. Se corrigió el rastreo sin relajar el control (PR #16).
- **Segunda corrida (run 49784562199, commit `15fc5462d23f`): PASS.**
  - Release linux-x64: 1.527 archivos, 36,5 MiB. Los dos smokes pasan contra el artefacto arrancado.
  - Paquete de 12,5 MB, SHA-256 `4554108fca58fcfd1398dc3246c99d3f9314b9e97533ab4b7493160886c68c58`, vence a las 24 h.
- **Verificación local del artefacto descargado** (antes de cualquier transferencia, como en V4):
  - SHA-256 del paquete OK;
  - los 1.527 hashes del manifiesto OK;
  - escaneo con los 53 marcadores, incluidos los del catálogo privado que no está en la CI: 0 hallazgos.
  - Del peso, 18 MiB son `sharp-libvips` (librería de imágenes de Next para Linux).
  - La copia queda en la carpeta privada de operación, fuera del repo. Para A2 se vuelve a construir desde el commit aprobado.
- L1. Validación de Cloudflare Access en el origen (JWT, con pruebas), apagada fuera de staging.
- L2. Empaquetado `standalone` con manifiesto y SHA-256, y control de artefacto.
- L3. Workflow manual de build en Linux x64 (si se aprueba la opción (a) de la decisión 2).
- L4. Arranque del artefacto exacto y smoke en Linux (en el runner de CI).

**Chequeo previo en el VPS (solo lectura):**
- P1. Última subida correcta a R2 y snapshot vigente (lo confirma el propietario).
- P2. Baseline: load, RAM, puertos y respuesta de los sitios por Cloudflare.

**En el VPS** (ventana a elección; unos 30 min; ningún servicio existente se reinicia):

| # | Operación | Reversión |
|---|---|---|
| V1 | Crear usuario de sistema `jonylif-academy` (sin shell ni home) | `userdel jonylif-academy` |
| V2 | Crear `/opt/jonylif-academy/{runtime,releases}` y `/etc/jonylif-academy/` | Borrar esas carpetas |
| V3 | Copiar Node 24 oficial (SHA-256 verificado) a `runtime/` | Borrar `runtime/` |
| V4 | Copiar el artefacto (SHA-256 verificado) a `releases/<commit>/` y enlazar `current` | Borrar la release |
| V5 | Escribir `staging.env`: `APP_ENV=staging`, flags apagados, sin base ni correo real, más el `aud` de Access | Borrar el archivo |
| V6 | Instalar y arrancar `jonylif-academy-staging.service` en `127.0.0.1:3000` | `systemctl disable --now` y borrar la unidad |
| V7 | Smoke local en el VPS: responde en loopback y rechaza sin JWT de Access | — |

**En Cloudflare:**

| # | Operación | Reversión |
|---|---|---|
| C1 | Guardar la configuración actual del túnel (privado) | — |
| C2 | Crear la app de Access para el hostname de staging (solo el correo del propietario) | Borrar la app |
| C3 | Agregar la regla `hostname de staging → http://127.0.0.1:3000` al túnel, dejando igual las otras | Reescribir la configuración de C1 |
| C4 | Verificar enseguida que el panel sigue respondiendo por el túnel | Si falla: C3 atrás de inmediato |

**Después:**
- S1. Smoke externo:
  - sin sesión de Access, el hostname redirige al login;
  - con sesión, el sitio responde;
  - una petición directa al origen sin JWT da 403.
- S2. Se repite la baseline P2 y se compara.

**Me detengo si:**
- el panel deja de responder;
- la load del VPS sube de forma sostenida por la academia;
- algún sitio cambia su respuesta;
- algo se sale de esta lista.

**Estado de los chequeos previos** (2026-12-16, solo lectura):
- **D5 decidido por el propietario:** `academia.jonathanlif.com.ar`.
  - No existe en la zona y no hay comodín.
  - Las rutas del Worker de la zona solo atrapan el apex y `www`.
  - La zona usa SSL `strict`.
  - El equipo de Access ya existe (su dominio va en `staging.env`, no en el repo).
  - La app nueva de Access copia la regla de la del panel: admite a un solo correo, el del propietario.
- **P1:** la última copia a R2 fue el 2026-12-16 a las 10:02 UTC, `rc=0`, 23 de 23 archivos. El snapshot de Hostinger lo confirma el propietario.
- **Artefacto para V4:** se reconstruye con el workflow manual desde el commit aprobado. Se verifica en local (SHA-256, manifiesto y los 53 marcadores) antes de transferirlo.

**Decisiones nuevas para A2:**
- **D5. Hostname de staging:** `academia.jonathanlif.com.ar` (decidido el 2026-12-16).
- **D6. Túnel:** agregar la regla al túnel existente del panel (recomendado: cero servicios nuevos) o crear un segundo túnel con su propio conector.
- **D7. Recursos:** `CPUQuota=50%`, `MemoryMax=768M`, `Nice=10` como punto de partida.

**Fuera de A2:**
- **A3:** base de staging, timers del outbox y del estado operativo, y correo real.
- **DEV-16:** producción, dominio público y backups de la base.

## 9. A2 ejecutada (2026-12-16, 11:53–11:59 UTC)

Aprobada por el propietario con `academia.jonathanlif.com.ar`, el túnel del panel y los límites de D7. Ningún servicio existente se reinició. Los registros crudos, los identificadores y la copia de la configuración del túnel quedan en la carpeta privada de operación, fuera del repo.

| Paso | Resultado |
|---|---|
| P2 línea base | 24 sitios y el panel registrados; carga de 0,5; 5,7 GB disponibles |
| Node | `v24.24.0` oficial, linux-x64: SHA-256 de `SHASUMS256.txt` verificado y la lista firmada por una clave de release de Node (firma correcta) |
| C2 Access | App «Academia staging», con la misma regla que el panel (un solo correo) y sesión de 24 h. Se creó **antes** de publicar el nombre |
| V1–V6 | Usuario `jonylif-academy`; `/opt/jonylif-academy/{runtime,releases,current}` de root y solo lectura; caché en `/var/cache/jonylif-academy`; `staging.env` 0640, sin secretos; unidad `jonylif-academy-staging` activa. Los 1.527 hashes del manifiesto coinciden en el servidor |
| V7 en el VPS | 403 en `/`, curso, API, `robots.txt` y 404, sin credencial y con un token falso; también como otro usuario. `X-Robots-Tag: noindex` y `no-store`. RSS de 112 MB, 0 reinicios |
| C1/C3 túnel | Copia de la versión 1; la regla `academia → http://127.0.0.1:3000` va entre el panel y el 404 (versión 2). cloudflared tomó la configuración sin reiniciarse. CNAME proxied creado |
| S1/S2 | Panel igual que antes; la academia redirige al login de Access; los 24 sitios con el mismo código; carga de 0,2 |

**Reversión** (en orden):
1. Borrar el CNAME.
2. Restaurar la versión 1 del túnel.
3. Borrar la app de Access.
4. `systemctl disable --now jonylif-academy-staging` y borrar la unidad, `/opt/jonylif-academy`, `/etc/jonylif-academy`, `/var/cache/jonylif-academy` y el usuario.

Nada de eso toca datos de otros sitios.

**Actualizar la release:**
- correr el workflow sobre el commit aprobado y verificarlo en local;
- extraerlo en `releases/<commit>` y verificar los hashes;
- cambiar `current`;
- `systemctl restart jonylif-academy-staging`;
- esperar el arranque: hasta 30 s, preguntando cada segundo, hasta que el servicio esté activo y `/` responda 403 sin credencial. Si no pasa, `current` vuelve sola a la release anterior. *(2026-12-16: con una espera fija de 4 s, un arranque en frío con `CPUQuota=50%` se tomó como falla y volvió atrás; el reintento arrancó en 1 s.)*;
- si arrancó, borrar las releases viejas: en `releases/` quedan solo la actual y la anterior (aprobado por el propietario el 2026-12-16). Si se reinstala la misma release, no se borra nada. Los paquetes siguen en la carpeta de operaciones local, fuera del repo.

Volver atrás es devolver `current` a la release anterior.

## 10. A3 ejecutada (2026-12-16): base de staging y captación con correo fake

Aprobado por el propietario el 2026-12-16 («si» al plan de 5 pasos y «si» a mergear, subir y probar).

**Base.** Supabase Free en una organización personal del propietario, no en la de la empresa (esa es Pro y tiene sistemas de clientes; un proyecto ahí cuesta y mezcla accesos). Región `sa-east-1`: el primer proyecto quedó en `us-west-2` y se rehízo, porque Supabase no cambia la región de un proyecto existente.
- Conexión por el *session pooler* (5432, IPv4). Supabase firma con su propia raíz (*Supabase Root 2021 CA*), que Node no trae: la verificación queda activa con `DATABASE_CA_FILE` y `MIGRATION_CA_FILE` (PR #25). Nunca `rejectUnauthorized: false`.
- Migraciones 0001–0004 con `MIGRATION_TARGET=staging` (solo hosts de Supabase y con el certificado). La credencial de administración vive solo en la carpeta de operaciones local.
- Rol de login de la app: hereda de `academy_app`, sin superusuario ni BYPASSRLS, límite de 10 conexiones y `statement_timeout` de 10 s. Probado: no crea tablas, no lee `auth.users`, no borra contactos ni cambia emails. `anon` y `authenticated` sin uso del esquema; las 14 tablas con RLS.

**VPS.** Antes de tocar nada, copia de la configuración (`staging.env.antes-a3`). Se agregan la conexión de la app, el certificado (`/etc/jonylif-academy/supabase-ca.crt`), `RATE_LIMIT_SECRET` y `OUTBOX_ENCRYPTION_KEY` generados en el VPS, `TRUSTED_IP_HEADER=cf-connecting-ip` (el túnel va directo a `127.0.0.1:3000`; la cabecera la escribe Cloudflare) y `CAPTURE_ENABLED=true`. El archivo sigue `0640 root:jonylif-academy`. Si el servicio no arrancaba, el script volvía solo a la copia.

**Releases.** `9d7f77f4e674` (cliente con certificado) y `7da68eb0231c` (la actual). La primera corrida de `9d7f77f4e674` falló por una carrera del smoke de Access entre rondas en el mismo puerto; se reintentó y se corrigió en el PR #26.

**Prueba.**
- El propietario se anotó en la lista de espera con su login: un contacto, una intención `accepted_pending`, una verificación vigente, un consentimiento y un correo `verification_email` en cola.
- El procesador del outbox no arrancaba desde la release: faltaba `zod`, porque Next solo traza lo que usa la web. PR #26: el armado copia los paquetes de los procesos y la CI los ejecuta desde una copia fuera del repo.
- Con `7da68eb0231c`: `claimed 1, sent 1, failed 0`, con correo `fake` (no sale nada).
- Después se borró el alta en una transacción, con la protección *append-only* de `consent_events` desactivada solo dentro de ella. La base quedó vacía y la protección activa.

**Procesador de correos programado** (pedido del propietario 2026-12-16, «programa lo de los correos»):
- `jonylif-academy-outbox.timer` cada 2 min (±10 s) corre `jonylif-academy-outbox.service`: `oneshot`, con el usuario de la app, la misma configuración y el mismo endurecimiento que la web.
- Límites más chicos que los de la web: `CPUQuota=20%`, `MemoryMax=256M`. Exposición de `systemd-analyze security`: 3.0.
- El código 2 (captación apagada) cuenta como éxito.
- Primera corrida a mano antes de habilitarlo y dos corridas programadas verificadas, sin errores. Solo registra contadores.
- Como consulta la base cada 2 minutos, el proyecto Free no se pausa por inactividad.
- Reversión: `systemctl disable --now jonylif-academy-outbox.timer` y borrar las dos unidades.

**Pendiente de A3:**
- ~~Advisors de Supabase~~ Corridos por el propietario desde el panel el 2026-12-16:
  - **Seguridad:** 0 errores y 2 avisos `function_search_path_mutable`. Se corrigieron con la migración 0005 (PR #29), aplicada en staging, más una prueba que lo exige para toda función del esquema.
  - **Rendimiento:** 0 errores, 0 avisos y 7 sugerencias informativas (claves foráneas sin índice propio e índices aún sin uso). Con tablas casi vacías no cambian nada. Se revisan antes de producción con tráfico real.
- ~~Confirmación con correo real~~ Hecha el 2026-12-16 con Resend (§11). La baja con correo real queda para cuando se prendan las novedades (decisión del propietario).
- Borrar el proyecto de `us-west-2` (lo hace el propietario).
- La política de conservación de datos sigue pendiente (gate Legal): hasta entonces, solo altas de prueba.

**Reversión.** Copiar `staging.env.antes-a3` sobre `staging.env` y reiniciar: la app vuelve a A2, sin base.

## 11. Correo real con Resend en staging (2026-12-16)

Aprobado por el propietario el 2026-12-16 («si podes entrar por ssh al servidor, hace todo»). Cumple P05 §119 y RL-04 para staging; producción sigue en DEV-16.

**Cuenta y dominio** (los hizo el propietario):
- Cuenta Resend propia, plan Free (100 por día y 3.000 por mes), sin tarjeta. El tope propio del sistema (80 y 2.500) queda por debajo.
- Dominio verificado: `academia.jonathanlif.com.ar`, región `sa-east-1`. Se eligió el subdominio para no tocar el correo existente de `jonathanlif.com.ar` (Hostinger).
- Registros cargados por la conexión directa de Resend con Cloudflare: DKIM en `resend._domainkey.academia` y `send.academia` como alias a los servidores de Resend (MX de rebotes y SPF). El subdominio no tiene DMARC propio: hereda el del dominio (`p=none`).
- Comprobado por DNS: MX, SPF y DMARC del dominio principal sin cambios.
- Seguimiento de clics y aperturas apagado: los enlaces llevan el token de verificación.
- Clave solo de envío (`academia-staging`). Comprobada sin enviar: la API responde `restricted_api_key` a una lectura. Vive en `staging.env` y en la carpeta de operaciones; nunca en el repo ni en el chat.

**Servidor.**
- Script con copia previa (`staging.env.antes-resend`) y vuelta automática si la web o el procesador no cargan la configuración.
- La clave viajó por la entrada estándar de SSH, no en un comando; la copia temporal se borró con `shred`.
- Cambios: `EMAIL_MODE=resend`, `RESEND_API_KEY` y `EMAIL_FROM` con el nombre «jonylif academy» y el buzón `hola` del dominio verificado (entre comillas en `staging.env`, por los espacios). Ese buzón no recibe respuestas: el subdominio no tiene MX de entrada. Novedades y entrega de R00 siguen apagadas.
- La web reinició en 2 s (403 sin credencial). Una corrida manual del procesador cargó la configuración: `claimed 0`. El timer sigue activo.
- El procesador sale con código 2 (cuenta como éxito) si la configuración no carga, así que el script exige la línea `outbox.run` en el registro.

**Prueba de punta a punta** (el propietario, con su login de Access y una dirección propia):

| Paso | Resultado |
|---|---|
| Alta en la lista de espera | Intención `accepted_pending`, consentimiento `requested/web_form` y un `verification_email` en cola |
| Envío | `claimed 1, sent 1, failed 0` en la siguiente corrida del timer, al primer intento, con el id de Resend guardado y el contenido cifrado borrado |
| Entrega | Bandeja principal de Gmail. **SPF, DKIM y DMARC: PASS** |
| Abrir el enlace | Muestra «Confirma tu correo» y no confirma nada (GET inocuo) |
| Pulsar «Confirmar mi correo» | «Ya estás en la lista de espera». Intención `confirmed`, verificación usada, consentimiento `confirmed/email_link` |
| Baja con correo real | **NOT RUN**: el enlace de baja solo va en el correo de novedades, apagado (`MARKETING_ENABLED=false`). Se prueba al prenderlas |

**Limpieza.** En una sola transacción que exigía exactamente un contacto, se borró el alta de prueba y los registros de idempotencia y de límites. Las 14 tablas del esquema quedaron en 0. El registro de envíos del panel de Resend conserva el destinatario según la retención del plan.

**Reversión.** Copiar `staging.env.antes-resend` sobre `staging.env` y reiniciar la web: vuelve al correo `fake`. Además, revocar la clave en el panel de Resend.


## 12. Cierre de DEV-15 (2026-12-16)

Pedido del propietario: «cerremos DEV 15».

**Comprobación externa del borde** (sin login, desde fuera):
- `http://` responde 301 a `https://`.
- HSTS: `max-age=15552000; includeSubDomains`.
- TLS 1.3. TLS 1.0 y 1.1, rechazados.
- `/`, curso, API, `sitemap.xml`, estáticos y favicon: 302 al login de Access, con `no-store`.
- **Observación para DEV-16:** `/robots.txt` responde 200 sin login, pero no viene de la app: es el *robots.txt gestionado* de Cloudflare para toda la zona (`Content-Signal` y bloqueo de bots de IA). No expone nada de staging. En producción pisaría el `robots.txt` de la app, que decide la indexación por entorno (RL-08): hay que apagarlo para ese hostname o alinearlo antes de abrir.

**Matriz ST:** ST-01 a ST-12 en PASS (§7). ST-04 sigue con la observación del snapshot de Hostinger, que confirma el propietario.

**Pasa a DEV-16 (producción), no bloquea staging:**
- Copias y restauración de la base (RL-02); hoy Supabase Free no trae backups descargables.
- `robots.txt` gestionado de Cloudflare (arriba).
- Nonce de CSP: descartado por ahora en ADR-0016. Se revisa si producción lo exige.
- Core Web Vitals de campo: NA hasta publicar (ADR-0016).
- Correo de producción: Resend Free admite un solo dominio. Si producción usa otro dominio, hay que mover el de staging o cambiar de plan (decisión del propietario).
- Baja con correo real: al prender las novedades.

**Tareas del propietario fuera de la matriz:** borrar el proyecto Supabase de `us-west-2`, que no usa nada.

**Estado que queda corriendo:** web `jonylif-academy-staging` y timer del procesador cada 2 min, con base de staging vacía, correo real por Resend, captación prendida y detrás de Access. Novedades, entrega de R00, analítica e indexación, apagadas.
