# ADR-0015 — Analítica propia mínima, UTMs, reporte y observabilidad (DEV-13)

- **Estado:** Implementada, en revisión (DEV-13)
- **Fecha:** 2026-12-15
- **Contexto:**
  - S05_P04 §4–§7 y matriz AN-01 a AN-10;
  - S02_P05 §6 (convención UTM y videos con enlace a R00) y §9 (reporte);
  - ADR-0013 §7 (`roadmap_delivery_success` quedó para este ticket);
  - documentación vigente de Supabase: «Securing your API» y «Row Level Security», consultadas el 2026-12-15. Los permisos se dan explícitos por rol; no hay vistas (en Supabase saltean RLS por defecto) ni funciones `security definer`; el esquema `academy` no está entre los expuestos.
- **Aprobación del plan:** el 2026-12-15 el propietario aprobó las cinco decisiones del plan (§3, §4, §6, §8 y §10).
- **Confirma:** D-S05-07 (analítica sin datos personales y apagada) y D-S05-08 de P04 (medición propia mínima, sin GA4, PostHog, Plausible, píxeles, grabación de sesiones ni fingerprint). Resuelve D-S05-09. D-S05-10 (retención, presupuestos y alertas) queda como **propuesta** hasta el gate Legal.

## Decisiones

1. **Diccionario cerrado y versionado** (`src/domain/analytics/events.ts`, detalle en `docs/analytics/eventos.md`).
   - Los 17 eventos heredados: 14 activos, 2 NA (`roadmap_delivery_success`, `roadmap_download_success`) y 1 futuro (`roadmap_feedback_submit`).
   - `ANALYTICS_SCHEMA_VERSION = 1`.
   - La base acepta solo los nombres activos y las páginas canónicas (restricción `check`). Una prueba compara la lista del código con la de la migración.
2. **Qué se guarda y qué no** (migración 0003).
   - `analytics_events` guarda nombre, emisor, hora del servidor, entorno (lo fija el servidor), página canónica, propósito, recurso y versión, día de la cohorte (solo en confirmaciones) y campaña saneada.
   - No guarda correo, hash del correo, IP, user agent, URL, referrer, cookies, tokens, texto escrito por la persona ni IDs de contacto, intención o sesión. Una prueba fija la lista exacta de columnas y otra busca, con un correo canario, que no aparezca nada de eso tras un recorrido completo.
3. **Sin identificador de sesión** (decisión 1 del plan).
   - Sin cookies, sin `localStorage` ni `sessionStorage`, sin fingerprint.
   - Se cuentan vistas por página, no personas ni sesiones. Las tasas que requieren sesiones salen NA hasta que el gate Legal apruebe un identificador.
4. **Campaña solo en la página de llegada** (decisión 2).
   - El navegador lee los `utm_*` de la URL actual y manda únicamente lo que pasa la lista cerrada de `src/domain/analytics/campaigns.ts`. El servidor vuelve a filtrarlo.
   - Lista cerrada: YouTube con medio `organic_video` u `organic_community`, campaña `roadmap_claude_code_2027`, contenido `<video>_description` o `<video>_pinned` para los seis videos de S02 más `v01`, término `r00`. También el correo `email`/`owned`/`t0_pdf`.
   - Alias histórico de lectura: `organic` → `organic_video`. Lo desconocido es `unknown`, nunca YouTube por defecto. Un parámetro repetido se ignora.
   - No se arrastra entre páginas ni se guarda en el navegador: no hay primer contacto ni último clic a 30 días.
   - La campaña de una solicitud se guarda en `intent_attribution` (dato del CRM, ligado a la intención y borrado con el contacto), solo con la analítica encendida. La confirmación la copia a su evento. El ID de la intención nunca llega a la analítica.
   - Una campaña mal formada se descarta y la solicitud sigue (`.catch(undefined)` en el contrato).
5. **Eventos de negocio desde la transición persistida.**
   - Solicitud: solo cuando se crea una intención NUEVA. Un replay, un doble clic, un segundo pedido o una recuperación no suman.
   - Confirmación: solo en la transición pendiente → confirmada, con la fila bloqueada. Dos confirmaciones simultáneas o una recuperación posterior no suman.
   - Opt-in: solo con la confirmación del enlace propio de novedades. Una baja seguida de un alta nueva confirmada es otro opt-in, y es legítimo.
   - La deduplicación es la propia transición dentro de la transacción: no hace falta una clave adicional derivada de datos de la persona.
   - Los eventos van dentro de la transacción de negocio, aislados con `SAVEPOINT`. Si el registro falla, se deshace solo el evento, el alta o la confirmación siguen, y el log anota `analytics.record_failed` con un código SQLSTATE.
6. **D-S05-09: correo y archivo separados; NA cuando falta evidencia** (decisión 3).
   - `roadmap_delivery_success` queda NA: sin webhook verificado no hay prueba de entrega al buzón. «Aceptado por el proveedor» (`outbox.status = sent`) se informa aparte, como hecho operativo.
   - `roadmap_download_success` queda NA: el servidor arma la respuesta pero no observa el final de la transferencia.
   - Se miden `roadmap_download_click` (clic en el navegador) y `roadmap_guide_open` (el servidor entregó la guía HTML a una sesión vigente). Abrir no es leer.
7. **Modos y gates** (decisión 5).
   - Apagado por defecto: `AnalyticsContext` null y la API responde 503 sin tocar la base.
   - Encendido requiere `ANALYTICS_ENABLED`, `DATABASE_URL` y `RATE_LIMIT_SECRET` (si falta algo, la configuración es inválida). En producción exige además el aviso de privacidad aprobado; sin él, queda cerrado aunque el flag esté encendido.
   - Los eventos del navegador se fijan al construir (`next.config.ts` → `NEXT_PUBLIC_ANALYTICS`), con la misma regla. Apagados, el código de envío no llega al bundle (verificado en el build).
   - **Consecuencia:** el flag del build y el del servidor tienen que coincidir. Un build con analítica contra un servidor apagado manda eventos que reciben 503, y el navegador lo anota en la consola (visto en la verificación). Cambiar el flag exige volver a construir.
8. **Retención propuesta, sujeta al gate Legal** (decisión 4).
   - Eventos sueltos: 30 días. Después se mueven a `analytics_daily` (totales por día local, sin identificadores) y se borran en la misma sentencia, de modo que nada se pierde ni se cuenta dos veces, ni con dos ejecuciones simultáneas.
   - Totales: 12 meses.
   - `npm run analytics:retention` existe y está probado en local, pero no se programa.
   - No toca CRM, consentimientos, campañas de solicitudes ni registros de seguridad. Las copias de respaldo siguen la política del proveedor y se documentan en P05.
9. **Roles mínimos** (migración 0003). Tres roles sin login; el rol con login de cada entorno hereda del suyo.
   - `academy_app` solo puede INSERTAR eventos: no los lee, cambia ni borra. Además lee y crea la campaña de su intención.
   - `academy_reporting` lee eventos y totales, y el estado de la cola de correos por columnas: sin `payload_encrypted`, `last_error`, `event_key` ni `intent_id`. No ve contactos, intenciones ni consentimientos.
   - `academy_retention` mueve y borra analítica. No ve personas ni la cola.
   - Todos con RLS. `anon` y `authenticated` sin permisos. Los roles de reporte y retención no se aceptan como `DATABASE_URL` de la app.
10. **API de eventos del navegador** (`POST /api/events`).
    - Solo el propio origen y JSON.
    - Cuerpo de hasta 1 KiB, estricto: un campo de más invalida el evento.
    - La página tiene que corresponder al evento. El recurso tiene que estar publicado en esa versión: kit con descarga para el clic, R00 solo en su landing, y el PDF de R00 solo si es la entrega vigente.
    - Topes: 120 eventos cada 10 minutos por origen (con proxy de confianza) y 5.000 por día en total.
    - Responde 204, y el navegador ignora cualquier error.
    - Vistas: al montar en el navegador, una por navegación (ni el render del servidor ni el prefetch cuentan). Recargar o volver a la página es una visita nueva.
    - No se mide en `/confirmar`, `/novedades/baja`, ayuda ni legales.
11. **Reporte semanal privado** (`npm run analytics:report`, rol de reporte). Escribe CSV y Markdown en `reports/`, que está ignorada por git y fuera del sitio.
    - Zona America/Argentina/Buenos_Aires y semanas de lunes a domingo. Solo el entorno pedido (por defecto, `production`).
    - Las confirmaciones cuentan por cohorte: a la semana de la solicitud, dentro de los 7 días de maduración.
    - Un denominador cero, una semana sin eventos o una métrica que no se mide dan NA, nunca 0 %.
    - Las vistas de YouTube se cargan a mano desde un CSV (sin API) y un ID de video se valida, nunca se inventa.
    - Columnas: ver `docs/analytics/eventos.md`. Se adaptó el ejemplo de S02: `sessions_utm` pasa a `arrivals_utm` (vistas con campaña, no sesiones), y lo que no se mide queda como columna con NA.
12. **Estado operativo separado de la analítica** (`npm run ops:status`). Informa la base, la cola (pendientes, atraso, leases vencidos, reintentos y fallos en 24 h), la cuota de correo del día y del mes, y el volumen de eventos.
    - Alertas propuestas: atraso de más de 15 minutos, lease vencido, fallos, cuota al 80 % o más, tope de eventos al 80 % o más, y base caída. Sale con código 1 si hay alguna.
    - No envía nada a servicios externos; el timer y el canal de alertas quedan para P05.
13. **Costo y cuota.** Se midieron 242 bytes por evento (tabla más índice, 5.000 filas).
    - Con el tope de 5.000 eventos diarios y 30 días de eventos sueltos, el peor caso es de unos 36 MB.
    - Los totales diarios ocupan mucho menos, porque se agrupan por día y dimensiones.
    - Sin servicios pagos.

## Alternativas descartadas
- **GA4, PostHog, Plausible o similares:** suman un tercero, cookies o scripts y una política de privacidad nueva. P04 los excluye salvo que la carga lo justifique, y no es el caso.
- **Calcular todo desde las tablas de negocio en el reporte, sin eventos:** no deja totales cuando se aplique la retención del CRM y obliga al rol de reporte a leer datos de personas.
- **Clave de deduplicación por HMAC del ID de intención:** innecesaria, porque la transición bajo bloqueo ya da exactamente una vez. Además crearía un vínculo recuperable entre analítica y CRM.
- **Decidir los eventos del navegador en cada petición:** obligaría a renderizar en el servidor páginas hoy estáticas (inicio, biblioteca, fichas) o a cargar siempre el código de medición.
- **Responder 204 con la analítica apagada:** escondería un error de configuración. Se prefiere el 503 explícito.

## Impacto
- Con la configuración por defecto no cambia nada para el público: ni código de medición en el navegador ni escrituras. La API nueva responde 503.
- La migración 0003 agrega tres tablas, un dominio y dos roles. El rol de la app gana solo `INSERT` en eventos y `SELECT`/`INSERT` en la campaña de su intención.
- `createIntent` y `confirmToken` reciben un parámetro opcional de analítica. Sin él, se comportan exactamente igual que antes.

## Pendiente de aprobación
- **Gate Legal:** aviso de privacidad (requisito para encender en producción), retención de 30 días y 12 meses, revisión de celdas chicas en el reporte y acceso interno.
- Encender en staging (DEV-15), con un build hecho con el flag.
- La lista de campañas, si se agregan videos o piezas.
