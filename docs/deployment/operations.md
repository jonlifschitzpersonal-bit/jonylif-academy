# Operación de la academia: monitoreo, responsables, calendario y presupuesto (DEV-16, RL-05 y RL-06)

**Fuente:** S05_P05 §8; ADR-0015 §9 y ADR-0021. **Fecha:** 2026-12-16.

**Estado:** en staging desde el 2026-12-16 (etapa 2) y en producción cerrada desde el mismo día (etapa 3): copia diaria y avisos por Telegram funcionando y ensayados en los dos. Los umbrales siguen siendo la propuesta de P05.

## 1. Responsable y canal

- **Responsable de operación e incidentes:** el propietario. Claude Code opera solo con su aprobación, por sesión.
- **Canal de avisos:** el bot de Telegram que ya usa el VPS (decidido el 2026-12-16), en el chat del propietario.
- **Horario:** sin guardia 24/7 ni tiempo de respuesta comprometido. Los avisos se miran como los del resto del VPS. El sitio no promete disponibilidad.

## 2. Señales

| Señal | De dónde sale | Staging, desde el 2026-12-16 | Producción cerrada, desde el 2026-12-16 |
|---|---|---|---|
| Base que no responde, cola atrasada (más de 15 min), envíos trabados o fallidos, cuota de correo al 80 % | `ops:status` (rol de reporte, solo contadores), corrido por el vigía cada 5 min | Aviso a Telegram al segundo fallo seguido, recordatorio cada 6 h y aviso al recuperarse. Ensayado: base inaccesible y correo rechazado | Igual, con su propio rol (`academy_reporting_production`) y su propio vigía; los mensajes dicen «producción» |
| Copia diaria fallida o ausente | Vigía: la unidad de copias falló, o no hay un `backup.run` en las últimas 26 h | Aviso a Telegram (mismas reglas) | Igual; copia a las 06:45 UTC |
| Servicio caído o reiniciándose | systemd (`Restart=on-failure`) y el vigía: servicio activo y 403 sin credencial | Aviso a Telegram (mismas reglas) | Abierta desde la A4 (2026-12-17): el vigía pide 200 en `127.0.0.1:3001` y, con el chequeo nuevo `publico`, 200 en `https://academia.jonathanlif.com.ar/` de punta a punta. El monitor de sitios del VPS no la mira, porque arma su lista con los dominios de Hestia y no se tocó |
| CPU, RAM, swap, OOM y carga del host | Alarma de presión del VPS (cada 5 min) | Activo, para todo el VPS | Sin cambios: ya nombra al culpable |
| Disco e inodos | Alarma de presión del VPS | Activo | Sin cambios |
| Certificado | Cloudflare (borde) y el monitor de sitios (origen) | Activo | Sin cambios |
| 5xx y latencia por ruta | Registros del servicio (`journalctl`), sin cuerpos ni cabeceras | Manual | Se evalúa con tráfico real; sin herramientas externas pagas |

**El vigía** es `/usr/local/sbin/jonylif-academy-vigia` (root, timer cada 5 min, estado en `/var/lib/jonylif-academy-vigia`). Usa el bot de Telegram del VPS sin copiar su token y se prueba sin enviar con `VIGIA_DRY=1`. Para apagarlo: `systemctl disable --now jonylif-academy-vigia.timer`. El de producción es una copia con otros nombres: `/usr/local/sbin/jonylif-academy-production-vigia`, `jonylif-academy-production-vigia.timer` y `/var/lib/jonylif-academy-vigia-production`. Decisión y hallazgos en [ADR-0021](../decisions/ADR-0021-respaldos-mantenimiento.md#actualización-2026-12-16-etapa-2-en-staging).

Ninguna señal lleva datos de personas: ni correos, ni tokens, ni URLs con token, ni IP. La app no registra cuerpos ni cabeceras, y el procesador de correos y el de copias solo imprimen contadores. Los registros de systemd rotan con la política del VPS (journald).

## 3. Umbrales iniciales

Son la propuesta de P05, no un SLA ni un resultado medido. Se revisan con la línea base de producción.

| Señal | Umbral | Acción |
|---|---|---|
| CPU o RAM del host | Más del 75 % sostenido 5 min | Revisar; si es la academia, bajar sus límites o pasar a mantenimiento |
| Disco | Más del 80 % o crecimiento anormal | Frenar publicaciones; revisar solo lo de la academia |
| Errores | Smoke que falla, o 5xx por encima del 2 % con volumen | Investigar; volver a la release anterior |
| Latencia p95 | Más del doble de la línea base, sostenido | Revisar saturación y la base |
| Cola de correos | La más vieja con más de 15 min, o reintentos anormales | Revisar Resend; si no entrega, apagar la captación sin perder altas |
| Cuotas | 80 % de cualquier límite | Avisar; frenar altas o envíos según el caso, sin cambiar de plan solo |
| Seguridad o datos | Filtración, consentimiento mal guardado, pérdida o borrador expuesto | Mantenimiento enseguida, guardar evidencia y avisar ([runbook §5](runbook-release-rollback.md)) |

Un solo fallo crítico de privacidad, de integridad o de otro sitio alcanza para frenar, aunque los promedios estén bien.

## 4. Calendario

| Cada | Qué | Quién |
|---|---|---|
| Día | Copia de la base (automática); mirar los avisos de Telegram | VPS / propietario |
| Mes | Ensayo de restauración ([backup-restore §4](backup-restore.md)); revisar cuotas de Supabase, Resend y R2; versión de Node 24 LTS (si hay una de seguridad, release nueva) | Propietario con Claude Code |
| Mes | `npm audit` y Dependabot sobre las dependencias de producción | Claude Code, en un PR |
| Año, o ante un incidente | Rotar las claves de Resend, el token de entrada de copias de cada entorno (se cambia su SHA-256 en el secreto `TOKENS` del Worker), la contraseña del rol de la app y la del rol de copias. La clave de copias no rota sola: una nueva obliga a guardar la anterior mientras haya copias cifradas con ella (28 días) | Propietario |
| Antes del 28/12/2026 | Confirmar la renovación del VPS (automática según la captura de P01; sin confirmar) | Propietario |

## 5. Presupuesto y cuotas (RL-06)

Objetivo: **USD 0 por mes adicional** (D-S05-08). Ningún servicio con tarjeta ni cambio de plan automático.

| Servicio | Plan | Límite que importa | Uso esperado | Si se acerca |
|---|---|---|---|---|
| VPS Hostinger KVM 2 | Ya contratado | Compartido con 24 sitios; la academia tiene topes de CPU y RAM | Staging: 112 MB RSS en reposo. Producción cerrada: unos 45 MB | Bajar los topes; no ampliar el VPS sin decisión |
| Supabase | Free, organización personal | 2 proyectos activos por persona, sumando todas sus organizaciones: staging y producción ocupan los dos (los pausados no cuentan), 500 MB de base por proyecto, pausa tras 7 días sin actividad | KB a pocos MB | Aviso al 80 %; un plan pago necesita decisión |
| Resend | Free | 100 correos por día, 3.000 por mes y un dominio, compartidos entre staging y producción | El tope propio es 80 y 2.500 | La cola espera; un plan pago necesita decisión |
| Cloudflare R2 | Free | 10 GB por mes, 1 millón de escrituras y 10 millones de lecturas por mes | Unos KB por día, 1 o 2 escrituras por día | Sin riesgo previsible |
| Cloudflare Workers (entrada de copias) | Free | 100.000 pedidos por día | 1 o 2 por día por entorno | Sin riesgo previsible |
| Cloudflare (DNS, túnel, Access) | Free | Access gratis hasta 50 usuarios | 1 usuario | — |

Las cuotas se vuelven a comprobar en el panel de cada proveedor en la revisión mensual: los planes gratuitos cambian.

## 6. Si el servicio no está disponible

- **Base pausada o caída:** la app muestra el error real, sin simular éxito. La captación queda sin efecto hasta que vuelva.
- **VPS caído:** el sitio no responde. Cloudflare muestra su página de error del túnel. Las copias siguen en R2.
- **Pérdida del VPS:** release desde el workflow, configuración desde la carpeta de operaciones y datos desde la última copia, en otro host. Es un procedimiento manual, sin plazo comprometido.
