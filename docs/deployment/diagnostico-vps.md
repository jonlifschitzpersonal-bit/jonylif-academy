# DEV-15 — Diagnóstico del VPS (A1, solo lectura)

**Fecha:** 2026-12-15, 22:20 a 22:35 UTC. **Autorización:** el propietario aprobó la revisión de solo lectura («sí») y señaló su carpeta de operación del VPS como fuente del acceso.

**Qué se hizo:** 3 sesiones SSH no interactivas con scripts de solo lectura, más lecturas `GET` a la API de Cloudflare (túneles, Access, zonas). No se instaló, escribió, reinició ni cambió nada en el servidor ni en Cloudflare.

Este informe es **saneado**: el repo es público (ADR-0004). No incluye IP, nombres de clientes, usuarios ni hostnames de administración. El inventario crudo y los scripts exactos que se corrieron están fuera del repo, en la carpeta privada de operación de la academia.

## Acceso
- **Cuenta:** root por clave. Es el único acceso disponible desde esta PC. La clave del usuario administrativo sin root no está en esta máquina. Se usó solo para leer.
- **Clave del cliente:** su huella coincide con la registrada en la documentación del VPS.
- **Huella del servidor:** ya estaba en `known_hosts` desde que se configuró ese acceso. Se conectó con `StrictHostKeyChecking=yes`, así que un cambio de huella habría cortado la conexión.
- **Configuración de SSH:** contraseña deshabilitada; root solo por clave.
- **Riesgo:** la documentación del VPS marca esta clave root como **temporal**, a revocar al cerrar las migraciones. El staging no debe depender de ella para operar (ver plan, §A2).

## 1. Sistema y runtime (evidencia)
| Dato | Valor |
|---|---|
| SO / kernel / arquitectura | Ubuntu 24.04.4 LTS · 6.8.0-147 · x86_64 |
| Panel | HestiaCP 1.10.10. Apache 2.4 como web, Nginx 1.31 como proxy, PHP-FPM |
| systemd / cgroups | 255 / cgroup v2 (permite límites `MemoryMax` y `CPUQuota` por unidad) |
| Node / Docker / Podman | **No instalados** (tampoco en rutas comunes) |
| Paquetes pendientes | 115 actualizaciones y reinicio pendiente por kernel. **Son del servidor, no de la academia: no se tocan** |
| Agentes | Monarx (seguridad), cloudflared, fail2ban, sysstat |

## 2. Capacidad (evidencia)
| Recurso | Ahora | Últimos 7 días (sar) |
|---|---|---|
| CPU | 2 vCPU, load 0,5 | Promedio diario 0,2 a 0,4; **picos de 1,7 a 6,8** (ráfagas de los sitios existentes) |
| RAM | 7,8 GiB, **5,5 GiB disponibles**; MySQL ~730 MB | Uso máximo sin caché 15 a 21 % |
| Swap | 4 GiB, 0,6 GiB en uso | — |
| Disco | 96 GB, 40 usados (41 %); inodos 4 % | — |
| Logs | `/var/log` 635 MB, journald 366 MB | — |
| OOM / reinicios | 0 OOM en 7 días; encendido hace 7 semanas | — |

**Lectura:** sobra memoria y disco para 1 GB / 5 a 10 GB de la academia. La CPU es el recurso escaso: los picos ya superan los 2 núcleos. La academia tiene que correr con prioridad baja y un techo de CPU para no competir con los sitios existentes en esos picos.

## 3. Red y puertos (evidencia)
- **Firewall:** política `DROP` en IPv4 e IPv6. Solo se acepta SSH (22) y web (80/443); IPv6 acepta 80/443 solo de rangos de Cloudflare. Loopback aceptado.
- **Origin-lock:** 80/443 están abiertos, y cada dominio tiene una regla de nginx que rechaza lo que no venga de Cloudflare. Lo aplica un script del VPS que **hay que correr a mano para cada dominio nuevo**.
- **Puertos en escucha:**
  - públicos: nginx 80/443, Apache 8080/8443 y el panel 8083 (los tres últimos cerrados por el firewall);
  - locales: MySQL 3306/33060, Apache 8081, nginx 8084, cloudflared 20241, agente de seguridad.
  - **3000 a 3010 libres.**
- **Discrepancia con la documentación del VPS:** dice que el FTP y el correo local están apagados, pero `proftpd` (21) y `exim4` (25/465/587) están corriendo. El firewall los bloquea desde afuera. Se informa al propietario; no es parte de la academia.
- **Riesgo para la academia:** el loopback es accesible para **cualquier usuario del servidor**, incluidos los PHP de los sitios alojados. Un puerto en `127.0.0.1` no es privado frente a otro sitio comprometido. Por eso la app tiene que validar la identidad en el origen (ver ADR-0018).

## 4. Sitios, proxy y túnel (evidencia)
- **Sitios:** 25 dominios web en 21 usuarios de Hestia, casi todos WordPress de terceros. Los vhosts de nginx hacen proxy a Apache; las plantillas son las de Hestia (`default`, `caching`, `hosting`, `php-fpm`, `proxy_ip`).
- **Cloudflare Tunnel:** un túnel sano, **gestionado desde el panel de Cloudflare**. El servidor guarda solo un archivo con el token, que no se leyó. Hoy publica un único hostname, el panel de Hestia, protegido con **Cloudflare Access** (una sola app de Access en la cuenta); el resto responde 404.
- **Zonas:** 18 en la cuenta, todas en plan Free. **Ninguna es de la academia**: no hay dominio propio todavía.
- **Conclusión:** la academia puede entrar por **el túnel y Access, sin tocar nginx, Apache, Hestia, el firewall ni el origin-lock**. Así no compite por 80/443 ni queda expuesta si alguien olvida correr el script de origin-lock.

## 5. Backups y operación (evidencia y lo que falta)
- **Hestia:** backups locales por usuario en `/backup` (7,4 GB, 46 archivos, última corrida hoy).
- **Copia externa:** espejo diario a Cloudflare R2 con 7 días de historial, según cron y documentación del VPS. **No se verificó** la última subida correcta: queda para el chequeo previo de A2.
- **Snapshot de Hostinger:** solo documentado; lo confirma el propietario desde el panel.
- **Monitoreo existente:** chequeo de presión cada 5 min con alertas a Telegram, recursos por sitio cada 10 min, reporte semanal, verificación de integridad de archivos (FIM) horaria, actualizaciones automáticas y fail2ban.
- **Rotación de logs:** logrotate y journald ya configurados.

## 6. Repositorio y artefacto
- **Candidata:** `main` con el PR #14 mergeado; lockfile fijo, Node 24.24.0.
- **El VPS es x86_64:** el artefacto se construye en Linux x64 (decisión 2 del plan) y no se copian `node_modules` de Windows.

## Desconocidos
- **Última subida correcta a R2 y prueba de restauración.** Se chequea antes de A2.
- **Snapshot de Hostinger vigente.** Lo confirma el propietario.
- **Comportamiento de la CPU con la academia corriendo:** se mide en staging con carga mínima.
- **Dominio de la academia y titularidad de la cuenta de Cloudflare a usar.** Decisión del propietario.
