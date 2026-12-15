# ADR-0018 — Runtime y entrada de staging en el VPS Hostinger

- **Fecha:** 2026-12-15 · **Estado:** propuesta, espera aprobación A2 · **Basada en:** `docs/deployment/diagnostico-vps.md` · **Concreta:** D-S05-03 (P01 V3 §13) y ADR-0003 (Node 24)

## Contexto
El VPS es compartido con unos 25 sitios de terceros, la mayoría WordPress, bajo HestiaCP. La CPU es el recurso escaso (picos de load de hasta 6,8 sobre 2 núcleos en la última semana); la memoria y el disco sobran. No hay Node ni Docker. El firewall de Hestia gestiona iptables con política `DROP`. Ya existe un túnel de Cloudflare gestionado desde el panel, con Access, que publica el panel.

## Decisión propuesta

### 1. Runtime: Node.js 24 + systemd (no Docker)
- **Node 24 LTS desde el tarball oficial `linux-x64`**, con SHA-256 verificado contra `SHASUMS256.txt` firmado. Va en `/opt/jonylif-academy/runtime/`. No se agrega ningún repositorio apt, no se toca el `PATH` global y no se mezcla con nada del servidor.
- **Usuario de sistema `jonylif-academy`:** sin shell, sin home y fuera de Hestia. No es un sitio de Hestia porque no se sirve por su nginx.
- **Unidad `jonylif-academy-staging.service`:**
  - escucha solo en `127.0.0.1:3000`;
  - `NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp` y escritura solo en la caché propia;
  - `MemoryMax=768M`, `CPUQuota=50%`, `Nice=10` y `IOWeight=50`: ante un pico, ceden los recursos de la academia y no los de los sitios;
  - reinicio acotado (`Restart=on-failure`, con límite de ráfaga).
- **Releases versionadas** en `/opt/jonylif-academy/releases/<commit>/`, con un enlace `current`. El rollback es cambiar el enlace y reiniciar solo esta unidad.
- **Configuración** en `/etc/jonylif-academy/staging.env`, permisos `0640 root:jonylif-academy`. Fuera del repo y del artefacto.
- **Por qué no Docker:**
  - Docker escribe sus propias cadenas de iptables, y el firewall de Hestia reescribe iptables cuando cambia una regla: dos dueños para el mismo firewall en un servidor con sitios de terceros;
  - suma un engine y un daemon en root más para mantener;
  - el aislamiento que agrega se consigue con el endurecimiento de systemd.

### 2. Entrada: Cloudflare Tunnel + Access (sin tocar nginx ni Hestia)
- **Hostname de staging** en una zona propia del propietario, agregado como una regla más al túnel existente, con destino `http://127.0.0.1:3000`.
- **App de Cloudflare Access creada ANTES que la regla**, con una política que solo admite al propietario, para que el hostname nunca quede abierto.
- **Validación en origen.** El loopback es accesible para los demás usuarios del servidor, así que la app rechaza toda petición sin un `Cf-Access-Jwt-Assertion` válido (firma RS256 contra las claves del equipo de Access, `aud` de la app y vencimiento). Requiere código nuevo en la app, con pruebas, antes del primer arranque en el VPS. Se activa con una variable de entorno de staging; en local y CI queda apagada.
- `noindex` sigue igual, como complemento y no como control.
- **Por qué no por nginx de Hestia:**
  - habría que crear un dominio web en Hestia, una plantilla propia y la regla de origin-lock;
  - si alguien olvida el script de origin-lock, el sitio queda expuesto sin WAF;
  - el túnel evita todo eso y no consume 80/443.
- **Riesgo del túnel compartido:** la configuración de ingreso se reemplaza entera en cada cambio. Un error podría cortar el acceso al panel. **Mitigación:**
  - guardar la configuración vigente antes de cambiarla;
  - agregar la regla sin tocar las demás;
  - verificar el panel enseguida;
  - si algo falla, volver a escribir la configuración guardada.
- **Alternativa más aislada:** un segundo túnel con su propio conector en el VPS. Suma un servicio. Se propone solo si el propietario prefiere no tocar el túnel del panel.

### 3. Artefacto
- **Construcción:** `output: "standalone"` de Next, en Linux x64 (decisión 2 del plan de staging).
- **Contenido:**
  - servidor;
  - `.next/static`;
  - `public/`;
  - scripts del procesador del outbox y del estado operativo, con sus dependencias de producción;
  - manifiesto con commit, versión de Node, arquitectura y SHA-256 de cada archivo.
- **Control:** `check:artifacts` se aplica también al artefacto.

## Consecuencias
- **Costo incremental:** USD 0. Túnel y Access en plan Free (Access gratis hasta 50 usuarios).
- **Huella en el servidor:**
  - un usuario de sistema;
  - `/opt/jonylif-academy`;
  - `/etc/jonylif-academy`;
  - una unidad systemd (más adelante, los timers del outbox);
  - una regla en el túnel y una app de Access.
- **Nada de Hestia, nginx, Apache, PHP, MySQL, firewall ni DNS de terceros.**
- **Rollback completo:**
  - quitar la regla del túnel y la app de Access;
  - `systemctl disable --now` de la unidad;
  - borrar `/opt/jonylif-academy` y `/etc/jonylif-academy`;
  - borrar el usuario.
- **Producción (DEV-16)** puede usar la misma forma con otra unidad, otro puerto y otro hostname. El dominio público y la entrada de producción (túnel o nginx de Hestia) se deciden en DEV-16.
- **Acceso de operación:** hoy depende de una clave root marcada como temporal. Antes de producción conviene una cuenta de operación propia con permisos mínimos (fuera del alcance de este ADR).
