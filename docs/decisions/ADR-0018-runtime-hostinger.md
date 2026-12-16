# ADR-0018 — Runtime y entrada de staging en el VPS Hostinger

- **Fecha:** 2026-12-15 · **Estado:** aprobada y ejecutada: A2 (2026-12-16) y A3 con base Supabase de staging y captación con correo fake (2026-12-16, plan-staging §10) · **Basada en:** `docs/deployment/diagnostico-vps.md` · **Concreta:** D-S05-03 (P01 V3 §13) y ADR-0003 (Node 24)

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

## Implementación local (2026-12-15, aprobada por el propietario)
- **`src/proxy.ts` y `src/server/access/`:** validación del JWT sin dependencias nuevas.
  - Las claves del equipo se guardan en memoria 10 minutos; ante una clave nueva se vuelven a pedir, como mucho una vez cada 30 segundos.
  - Sin claves, responde 503: nunca deja pasar.
  - Variables: `ACCESS_ENFORCED`, `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD`.
  - **`APP_ENV=staging` exige `ACCESS_ENFORCED`:** sin eso, la configuración es inválida y el proxy responde 503 a todo.
  - Dos pruebas de `env` que usaban staging sin Access reciben ahora esa configuración. Lo que comprueban no cambió.
- **Efecto del proxy en todos los entornos:** Next guarda en memoria el cuerpo de cada petición para clonarlo (10 MB por defecto). Se acota con `proxyClientMaxBodySize: "16kb"`.
  - Más allá del tope, Next recorta el cuerpo y la API dejaba de ver su tamaño real: las 5 pruebas de 256 KiB pasaron de 413 a 400. Se detectó en `npm run check`.
  - **Corrección:** el proxy responde el mismo 413 (`{"error":"invalid_request"}`, `no-store`) cuando el `Content-Length` declarado supera 16 KB.
  - **Límite conocido:** un cuerpo sin `Content-Length` (chunked) de más de 16 KB llega recortado y la API lo rechaza con 400 en vez de 413. Sigue rechazado y sin efecto en la base. Los navegadores siempre envían `Content-Length` con `fetch` y JSON.
- **`npm run smoke:access`** (en `check` y en la CI): sobre el build real, en staging responden 403 sin token, con token mal formado y con `alg: none` las páginas, el 404, robots, sitemap, el ícono, un archivo de `_next/static` y la API. Sin configuración, todo da 503. El build se hace sin esas variables: confirma que se leen al arrancar.
- **`npm run package:release`** (con `NEXT_OUTPUT=standalone`):
  - Turbopack rastrea todo el proyecto por la ruta de la guía, y Next copia los `.env` al standalone. Por eso la release se arma con **lista de permitidos**: `server.js`, `package.json`, `.next` del servidor, `node_modules` rastreados (25 paquetes), `.next/static`, `public/` y los 19 archivos de los procesos del servidor.
  - Además, `outputFileTracingExcludes` saca `docs`, `tests`, `reports`, `test-results` y similares del standalone.
  - **Falla si** hay un `.env`, un mapa de fuente, un ZIP o PDF, o un marcador privado en lo que atiende la web (todos los marcadores, incluido el catálogo privado si está).
  - **Los procesos del servidor** no se sirven por HTTP y tienen que ser idénticos a lo versionado en git. Se escanean con los marcadores estáticos, porque la plantilla del correo de R00 nombra el recurso y ya está en el repo público.
  - **Manifiesto:** commit, árbol limpio, Node, plataforma, Next, destino y SHA-256 de cada archivo.
  - **Prueba local** (Windows, valida el mecanismo): 1.768 archivos y 20,4 MiB. Los dos smokes pasan con `node server.js` del artefacto, y los procesos arrancan desde la release.
- **`.github/workflows/release-artifact.yml`:**
  - solo `workflow_dispatch`, Ubuntu 24.04 x64, sin secretos;
  - verifica, construye, arma, prueba el artefacto arrancado, empaqueta con SHA-256 y lo guarda 1 día;
  - GitHub solo permite dispararlo cuando el archivo está en `main`.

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
