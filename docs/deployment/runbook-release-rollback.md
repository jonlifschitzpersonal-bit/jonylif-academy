# Runbook: publicar una versión y volver atrás (DEV-16)

**Fuente:** S05_P05 §9 y §10; ADR-0018 y ADR-0021. **Fecha:** 2026-12-16.

**Estado:** staging funciona así desde DEV-15. Producción existe desde la etapa 3 (2026-12-16), **cerrada**: Access solo para el propietario, mantenimiento prendido y todas las funciones apagadas. Nada de esto autoriza abrirla (A4).

## 1. Reglas

- Se publica una versión exacta: un commit, una release del workflow manual, el SHA-256 del paquete y los hashes del manifiesto. No hay despliegue automático con cada push.
- En producción, cada publicación lleva la aprobación del propietario **por versión y por función** (A4, RL-09). Una aprobación de staging no vale para producción.
- Solo se tocan cosas de la academia: su servicio, su carpeta, su configuración, su regla del túnel y su app de Access. Nada de reboot, reinstalación, restauración global del VPS ni limpieza masiva.
- Antes de cualquier cambio: una copia de la base (ADR-0021) y una copia del archivo de configuración que se va a tocar.
- Me detengo si se cae el panel, si otro sitio cambia su respuesta, si la carga del VPS sube de forma sostenida por la academia o si algo se sale de lo aprobado.

## 2. Entornos

| | Staging | Producción (abierta desde la A4, 2026-12-17) |
|---|---|---|
| Hostname | `staging-academia.jonathanlif.com.ar` (hasta el 2026-12-16 fue `academia`) | `academia.jonathanlif.com.ar` |
| Entrada | Túnel + app de Access «Academia staging» (solo el propietario) | Túnel, **sin Access** desde la A4 (2026-12-17). La app «Academia producción» se borró; su configuración quedó guardada en la carpeta de operación para recrearla |
| Servicio | `jonylif-academy-staging`, `127.0.0.1:3000` | `jonylif-academy-production`, `127.0.0.1:3001` |
| Configuración | `/etc/jonylif-academy/staging.env` | `/etc/jonylif-academy/production.env` |
| Base | Supabase Free de staging (`sa-east-1`) | Supabase Free propio (`sa-east-1`), con usuarios `academy_production`, `academy_backup_production` y `academy_reporting_production` |
| Correo | Resend, clave `academia-staging` | Resend, clave `academia-produccion` (solo envío), mismo dominio verificado |
| Releases | `/opt/jonylif-academy/releases/<commit>`, enlace `current` | Mismo árbol, con su propio enlace `current-production` |
| Caché de Next | `/var/cache/jonylif-academy` | `/var/cache/jonylif-academy-production`, montada en la misma ruta solo para el servicio de producción |
| Procesos | `jonylif-academy-{outbox,backup,ops-status,vigia}` | `jonylif-academy-production-{outbox,backup,ops-status,vigia}`; copia diaria a las 06:45 UTC |

Como comparten el árbol de releases, actualizar staging **nunca** pisa ni borra la release a la que apunta `current-production` (lo controla el script de actualización desde la etapa 3).

## 3. Publicar una versión

1. **Congelar:** commit aprobado, workflow manual `release-artifact`, descarga y verificación en local (SHA-256 del paquete, hashes del manifiesto y escaneo con los marcadores del catálogo privado). Confirmar aprobación y ventana.
2. **Línea base:** carga, RAM y disco del VPS, y respuesta de los 24 sitios y del panel. Última copia de la base correcta y un ensayo de restauración reciente (de menos de 30 días).
3. **Copia previa:** `db:backup` a mano, y que termine con `backup.run`.
4. **Migración**, si la versión trae una: tiene que ser compatible con la versión anterior (solo agrega; no borra ni renombra columnas en uso). Se aplica con la credencial de administración desde la carpeta de operaciones.
5. **Instalar:** extraer en `releases/<commit>`, verificar los hashes en el servidor, cambiar `current` y reiniciar solo el servicio de la academia.
6. **Arranque:** hasta 30 s, preguntando cada segundo, hasta que el servicio esté activo y responda lo esperado (403 sin credencial en staging; 200 en producción abierta). Si no, `current` vuelve sola a la release anterior.
7. **Comprobar desde fuera:** rutas aprobadas, 404 real, `robots.txt` y sitemap según el entorno, `canonical`, ninguna ruta de staging ni de borradores, y que los 24 sitios y el panel sigan igual.
8. **Smoke de captación con correo real**, solo si esa función está aprobada: una sola alta con una dirección propia permitida, confirmación y, si aplica, baja. Se anota aparte del tráfico real.
9. **Observar** a los 15 min, a la hora y a las 24 h: estado de la base y de la cola de correos, errores del servicio, carga y memoria. Es un procedimiento humano: no hay guardia 24/7.
10. **Registrar:** versión, hora, quién aprobó, qué funciones quedaron prendidas, resultados e incidentes.

En `releases/` quedan la release actual y la anterior. Las demás se borran solo después de un arranque correcto.

## 4. Volver atrás

| Qué falla | Cómo se vuelve | Cuánto tarda |
|---|---|---|
| **La app nueva** (error, 5xx, rendimiento) | `current` a la release anterior y reinicio del servicio. Smoke del punto 7 | Menos de 1 minuto |
| **No hay una versión anterior buena** | `MAINTENANCE_MODE=true` en la configuración y reinicio: 503 neutro en todo el sitio, sin captación ni correos, sin perder datos | Menos de 1 minuto |
| **Configuración** (env, unidad) | Volver a la copia `*.env.antes-<cambio>` y reiniciar | Menos de 1 minuto |
| **Túnel** | Restaurar la versión anterior de su configuración (la copia queda en la carpeta de operaciones) | Inmediato; cloudflared la toma sin reiniciarse |
| **DNS** | Borrar o devolver el registro. Puede tardar según el TTL: mientras tanto, mantenimiento o Access | Minutos |
| **Una función prendida** (captación, novedades, R00, analítica) | Apagar su flag y reiniciar. Los datos quedan; la cola pendiente queda guardada y sale cuando se vuelva a prender, salvo que se decida cancelarla | Menos de 1 minuto |

Una migración no se revierte con un «down»: se corrige con otra migración hacia adelante. Por eso tienen que ser compatibles con la versión anterior (paso 4).

## 5. Datos: no restaurar encima de producción

Restaurar una copia sobre producción borra las altas y, sobre todo, las **bajas** posteriores a la copia. Por eso, ante un problema de datos:

1. **Frenar escrituras:** mantenimiento, o la captación apagada. El procesador de correos se detiene solo en mantenimiento.
2. **Copia forense:** `db:backup` en ese momento, cifrada como todas.
3. **Reconstruir aparte:** restaurar la última copia buena en una base descartable (`db:restore-drill` o una base de staging vacía) y comparar con la copia forense: altas, confirmaciones, bajas y retiros de consentimiento posteriores.
4. **Reparar hacia adelante** en producción, con un script revisado y aprobado. Si alguien se dio de baja después de la copia, la baja gana siempre.
5. **No reenviar:** la cola restaurada queda cancelada (ADR-0021). Un correo que ya salió no se puede retirar.
6. Una restauración completa sobre producción necesita la aprobación específica del propietario, una pérdida aceptada por escrito y la revisión legal sobre a quién avisar.

Si se filtró algo (un enlace, una clave, un archivo): revocar enlaces, rotar las claves afectadas, cerrar el acceso al archivo y purgar la caché de la academia en Cloudflare, no la de otros sitios. Si alguien ya lo descargó, no se promete borrar copias de terceros.

## 6. Escenarios

| Escenario | Señal | Acción |
|---|---|---|
| Base caída o pausada | `ops:status` da «La base no responde»; las API dan 503 | Revisar el estado en Supabase. La app ya muestra el error real, sin simular éxito. Si se pausó, reanudarla desde el panel. No se genera tráfico artificial para evitar la pausa: el procesador cada 2 minutos ya la evita |
| Correo caído o rechazado | Cola con atraso de más de 15 min, o fallos | La cola reintenta sola. Si Resend rechaza (dominio, clave, cuota), apagar la captación hasta corregir. Las altas quedan guardadas |
| Cuota de correo al 80 % | Alerta de `ops:status` | Avisar. Sin cambio de plan automático; si se llega al tope propio, la cola espera al día siguiente |
| Borrador o dato expuesto | Escaneo, reporte o canario | Mantenimiento enseguida, guardar la evidencia, purgar la caché y avisar al propietario |
| Otro sitio afectado | Monitor de sitios del VPS, o la línea base | Revertir solo lo de la academia (§4) y comparar con la línea base |
| VPS sin memoria | Alarma de presión del VPS | La academia tiene sus topes (`MemoryMax`); si es la causa, bajar sus límites o pasar a mantenimiento |

## 7. Ensayos en staging (etapa 2, 2026-12-16)

Aprobados por el propietario («aprobado y hacelo todo vos»). Cada ensayo copió la configuración antes y la restauró al final, con una comparación byte a byte.

| # | Ensayo | Resultado | Tiempo |
|---|---|---|---|
| 1 | Versión N (`82ab4b33d46c`) → N-1 (`3bfa9a1847bb`) → N, cambiando `current` y reiniciando | PASS: 403 sin credencial en cada paso | 2,3 s y 2,0 s hasta responder |
| 2 | Mantenimiento prendido y apagado | PASS. Sin login sigue el 403 (Access va primero). La misma release sin Access da 503 en página y API, con el texto de mantenimiento. El procesador de correos no envía («Modo mantenimiento: no se envían correos») | 1,9 s prender y 1,9 s apagar |
| 3 | Base inaccesible para el procesador (credencial inválida) | PASS: sale con error `28P01`, sin datos; con la credencial buena vuelve a funcionar | Inmediato |
| 4 | Base inaccesible para el estado operativo → aviso | PASS después de corregir el vigía (ADR-0021, actualización): «La base no responde.» llegó a Telegram en la 2.ª corrida y la recuperación avisó sola | Con el timer: entre 5 y 10 min |
| 5 | Correo rechazado: clave de Resend inválida, con un alta sintética `@example.test` y el procesador programado frenado | PASS: Resend rechazó (`validation_error`); el correo quedó `failed`, sin contenido cifrado y sin reintento; «1 correo(s) fallaron en las últimas 24 h.» llegó a Telegram. No salió ningún correo | 2,8 s el procesador |
| 6 | Copia programada y restauración real | PASS: [backup-restore §5](backup-restore.md) | 2,0 s la copia; 10,2 s el ensayo |
| 7 | Línea base de los 24 sitios del VPS antes y después | PASS: mismos códigos en los 24 (21 × 200, 2 × 301, 1 × 403). Tiempo medio 1,12 s antes y 1,07 s después. Carga entre 0,3 y 1,1. Sin unidades fallidas | — |

Al terminar se borraron los datos sintéticos y los contadores de cuota que sumó el ensayo 5: staging quedó vacía.

El cambio de configuración (§4) se ensayó con los ensayos 2, 3 y 5: copia `*.antes-e7`, cambio, reinicio y vuelta. La instalación de la copia programada también se deshizo sola de verdad, cuando falló la primera copia.

## 8. Ensayos en producción cerrada (etapa 3, 2026-12-16)

Aprobados por el propietario («si» a la etapa 3). Con la base vacía y producción cerrada.

| # | Ensayo | Resultado | Tiempo |
|---|---|---|---|
| 1 | Instalación con vuelta automática | El primer intento se deshizo solo por un control mal escrito del propio script (tomó el `=` final de una clave base64 como variable vacía): no quedó nada instalado. Corregido, el segundo intento: PASS | Arranque en 1 s |
| 2 | Primera corrida de cada proceso | Procesador de correos: sale sin enviar (mantenimiento). Estado operativo: base `up`, sin alertas. Copia: `backup.run`, 0 filas, 1.531 bytes, `r2:daily`. Vigía: sitio, estado y copias en ok | 1,7 s la copia |
| 3 | Versión N (`82ab4b33d46c`) → N-1 (`3bfa9a1847bb`) → N, cambiando `current-production` | PASS: 403 sin credencial en cada paso; staging no se tocó | 2,3 s y 1,9 s |
| 4 | Copia de producción bajada de R2 y restaurada | PASS: [backup-restore §6](backup-restore.md) | 9,8 s |
| 5 | Desde afuera, sin login | PASS: página, curso, API, sitemap y JWT falso piden login. Excepción: `robots.txt` lo sirve Cloudflare antes de Access (RL-08) | — |
| 6 | Línea base de los 24 sitios antes y después | PASS: mismos códigos (21 × 200, 2 × 301, 1 × 403). Tiempo medio 0,78 s antes; 0,96 s y 0,83 s en dos mediciones después (ruido de red). Carga entre 0,3 y 0,6. Sin unidades fallidas. Producción usa unos 45 MB | — |

El modo mantenimiento y la base caída no se repitieron: es el mismo código que en staging (§7) y producción ya está en mantenimiento.

## 9. Cambio de release en producción cerrada (2026-12-17)

Aprobado por el propietario («Si»). Producción pasó de `82ab4b33d46c` a `e61f28c9316a`, que staging ya tenía instalada: solo se cambió `current-production`, sin reinstalar.

| Paso | Resultado |
|---|---|
| Copia previa de la base de producción a R2 | PASS (0 filas, 1,9 s) |
| Manifiesto de la release en el VPS | 2360 archivos, 0 distintos |
| Flags | Sin cambios: mantenimiento prendido; captación, R00, novedades, analítica e indexación apagadas |
| Cambio y arranque | 3,6 s; activo y 403 sin credencial en `/`, el curso, la ayuda, la privacidad y una ruta inexistente |
| Vigía y errores después del reinicio | Vigía OK; 0 errores |
| Línea base | Las 24 webs del VPS con los mismos códigos antes y después; los mismos servicios activos; 0 unidades fallidas |

La release anterior (`82ab4b33d46c`) sigue en disco para volver atrás con el mismo cambio de enlace (§4).

## 10. Apertura informativa (A4, 2026-12-17)

Autorizada por el propietario («hacelo y subí todo y hacé todo»). Release `80e7312e07de` (legales v1 y contacto, PR #58).

| Paso | Resultado |
|---|---|
| Release del workflow, verificada en local | SHA-256 del paquete OK; manifiesto con 2361 archivos, 0 distintos; 53 marcadores y 0 hallazgos |
| Staging | Copia previa, cambio en 2 s, 403 sin credencial en todas las rutas, vigía OK, 0 errores, las 24 webs iguales |
| Producción cerrada | Copia previa, cambio en 3,1 s, flags sin cambios |
| Apertura, paso 1 (app) | `MAINTENANCE_MODE=false`, `ACCESS_ENFORCED=false`, `INDEXING_ENABLED=true`; vigía con `WEB_EXPECT=200`. Arranque en 1 s; 200 en inicio, curso, ayuda, privacidad y términos; 404 en lo apagado; `index, follow` y `canonical` correctos; sitemap con 5 URLs. Access de Cloudflare siguió protegiendo durante este paso |
| Apertura, paso 2 (Cloudflare) | Borrada la app de Access «Academia producción» (configuración guardada). Quedan «Academia staging» y el panel |
| Smoke público (RL-10) | 200 y 404 esperados desde internet; sin cookies; CSP, HSTS, `nosniff` y `Referrer-Policy` presentes; staging sigue en 302 a Access; las 24 webs del VPS iguales; 0 unidades fallidas |
| Vigía | Nuevo chequeo `publico`: pide `https://academia.jonathanlif.com.ar/` de punta a punta (Cloudflare y túnel) y avisa por Telegram como los demás |

**Observación:** Cloudflare Web Analytics está prendida para toda la zona `jonathanlif.com.ar` con una regla única (`host: *`), y el plan gratuito no admite una segunda regla para excluir la academia. Su script se inyecta en el HTML, pero la CSP de la app lo bloquea, así que no se junta nada y el aviso de privacidad sigue siendo correcto. Queda un error en la consola. Arreglo propuesto: responder con `Cache-Control: no-transform` en las páginas de la academia, para que Cloudflare no modifique el HTML. Va en la próxima release, después de probarlo en staging.

**Volver atrás:**
- **Cerrar sin perder nada:** `MAINTENANCE_MODE=true` en `/etc/jonylif-academy/production.env` y reiniciar el servicio. El sitio responde con la página de mantenimiento.
- **Volver a la configuración cerrada completa:** restaurar `production.env.antes-a4` y el vigía `.antes-a4`, reiniciar y recrear la app de Access con la configuración guardada. La audiencia nueva va en `ACCESS_AUD`.
- **Versión anterior:** `e61f28c9316a` sigue en disco (§4).
