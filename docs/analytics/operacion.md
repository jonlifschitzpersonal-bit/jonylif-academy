# Analítica y estado operativo: operación y política propuesta

Decisiones en ADR-0015. **Todo lo que dice «propuesta» espera el gate Legal.** Hasta entonces, la analítica queda apagada fuera de local y CI, y solo se usan datos sintéticos.

## Encender (solo con aprobación)
1. Aprobar el aviso de privacidad (gate Legal). En producción, sin él, la analítica no se enciende aunque el flag esté en `true`.
2. Construir y ejecutar con la misma configuración: `ANALYTICS_ENABLED=true`, `DATABASE_URL` y `RATE_LIMIT_SECRET`. Los eventos del navegador se fijan **al construir**: si el build y el servidor no coinciden, o no se mide nada en el navegador, o se pierden eventos con 503.
3. Primero en staging (DEV-15).

## Roles de base de datos
Los crea operación, fuera de las migraciones; cada uno hereda de su rol sin login:

| Uso | Hereda de | Puede |
|---|---|---|
| App web (`DATABASE_URL`) | `academy_app` | agregar eventos (no leerlos); crear y leer la campaña de su intención |
| Reporte y estado (`REPORT_DATABASE_URL`) | `academy_reporting` | leer eventos, totales y el estado de la cola (sin payload, error, clave ni intención) |
| Retención (`RETENTION_DATABASE_URL`) | `academy_retention` | mover eventos a totales y borrar lo vencido |

Nunca la credencial de migración en tiempo de ejecución. Ningún secreto con prefijo `NEXT_PUBLIC_`.

## Comandos
- `npm run analytics:report -- --from <lunes> --weeks <n> [--youtube vistas.csv] [--env production] [--out reports]`
  - Escribe CSV y Markdown en `reports/` (ignorada por git). Es un documento interno: no se publica ni se sube a herramientas externas.
  - `vistas.csv` se arma a mano desde YouTube Studio: `week_start,video_code,video_id,views`. El `video_id` real va solo si se conoce; nunca se inventa.
- `npm run analytics:retention`: propuesta, ejecución manual. No se programa hasta aprobar la retención.
- `npm run ops:status`: estado de la base, la cola de correos, las cuotas y el volumen de eventos. Sale con código 1 si hay alertas.

## Retención (propuesta)
| Dato | Conservación | Cómo se borra |
|---|---|---|
| Eventos sueltos (`analytics_events`) | 30 días | Se mueven a totales diarios y se borran en la misma sentencia |
| Totales diarios (`analytics_daily`) | 12 meses | Se borran |
| Campaña de una solicitud (`intent_attribution`) | Lo que viva la intención | Se borra con el contacto (cascada); sigue la política del CRM, no esta |
| Reportes en `reports/` | A definir por el propietario | Manual |
| Copias de respaldo | Política del proveedor de base | P05 documenta y prueba la restauración |

No se aplica a contactos, intenciones, consentimientos ni registros de seguridad: cada finalidad tiene su propia política.

**Celdas chicas:** con poco tráfico, una semana con 1 o 2 solicitudes de una campaña puede ser reconocible si se cruza con otra fuente. El reporte es interno y sin datos personales, pero no se comparte fuera del equipo. Para compartirlo, se propone agrupar las celdas menores a 5.

## Cuota y costo
- Medido: 242 bytes por evento (tabla más índice).
- Tope: 5.000 eventos de navegador por día (`ANALYTICS_LIMIT_GLOBAL_DAY`) más los de negocio, que están acotados por los topes de captación.
- Peor caso con 30 días de eventos sueltos: unos 36 MB. Los totales diarios ocupan mucho menos.
- Sin servicios pagos. `ops:status` avisa al 80 % del tope diario.
- No se genera tráfico artificial para mantener activa la base.

## Alertas propuestas (para P05; no se configuró ninguna)
| Alerta | Umbral inicial | Validar en staging |
|---|---|---|
| Base no disponible | cualquier fallo de conexión | sí |
| Correo pendiente con atraso | más de 15 min | ajustar al intervalo real del timer |
| Envío con lease vencido | 1 o más | sí |
| Correos fallidos | 1 o más en 24 h | evaluar falsos positivos |
| Cuota de correo | 80 % del día o del mes | sí |
| Volumen de analítica | 80 % del tope diario | sí |
| Integridad de archivos de R00 | `delivery.file_error` en el log | definir con P05 |

## Logs
Solo un evento y un código, por ejemplo `analytics.record_failed` con el SQLSTATE, `events.rate_limited` o `events.db_error`. Nunca cuerpo, URL, IP, correo, token ni cookie. El identificador de correlación operativo queda para P05 y nunca se cruza con la analítica.
