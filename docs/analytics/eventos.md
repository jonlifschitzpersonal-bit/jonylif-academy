# Diccionario de eventos (versión de esquema 1)

Fuente de verdad: `src/domain/analytics/events.ts`. Decisiones: ADR-0015. Si este documento y el código difieren, gana el código, y este documento se corrige en el mismo cambio.

## Reglas generales
- Solo se aceptan los nombres, páginas y propiedades de esta lista. Un campo de más invalida el evento.
- **Nunca:** correo (ni su hash), IP, user agent, URL o pathname, referrer, cookies, tokens, texto escrito por la persona, ni IDs de contacto, intención o sesión.
- La hora y el entorno (`local`, `ci`, `staging`, `production`) los pone el servidor. El reporte usa solo el entorno pedido.
- El navegador manda únicamente vistas y clics. Las altas, confirmaciones, entregas y consentimientos los registra el servidor en la transición persistida.
- Apagado por defecto (`ANALYTICS_ENABLED=false`).

## Eventos

| Evento | Estado | Emisor | Página | Recurso | Disparador exacto |
|---|---|---|---|---|---|
| `home_view` | activo | navegador | `home` | — | Inicio montado tras una navegación efectiva (no prefetch ni render del servidor) |
| `course_view` | activo | navegador | `course` | — | Página del curso montada |
| `resource_list_view` | activo | navegador | `resource_list` | — | Biblioteca pública montada |
| `resource_view` | activo | navegador | `resource_detail` | sí | Ficha de un recurso publicado (no R00) |
| `resource_download_click` | activo | navegador | `resource_detail` | sí | Clic en «Descargar» de un kit con descarga. Es un clic, no una transferencia |
| `waitlist_form_view` | activo | navegador | `waitlist_form` | — | Formulario de lista de espera visible (captación abierta) |
| `waitlist_signup_requested` | activo | servidor | `waitlist_form` | — | Intención de curso **nueva** persistida |
| `waitlist_signup_confirmed` | activo | servidor | — | — | Transición pendiente → confirmada de la intención de curso |
| `roadmap_view` | activo | navegador | `roadmap` | R00 | Landing de R00 montada |
| `roadmap_request` | activo | servidor | `roadmap` | — | Intención de roadmap **nueva**. Reenvío o recuperación no es lead nuevo |
| `roadmap_email_confirmed` | activo | servidor | — | — | Transición pendiente → confirmada del roadmap. No activa curso ni novedades |
| `roadmap_delivery_success` | **NA** | — | — | — | Entrega al buzón según el proveedor. Sin webhook verificado no se mide (D-S05-09) |
| `roadmap_download_click` | activo | navegador | `roadmap_delivery` | entrega vigente | Clic en «Descargar PDF» con sesión vigente |
| `roadmap_download_success` | **NA** | — | — | — | Archivo recibido completo. El servidor no observa el final de la transferencia |
| `roadmap_guide_open` | activo | servidor | — | entrega vigente | El servidor entregó la guía HTML verificada a una sesión vigente. Abrir no es leer |
| `marketing_opt_in` | activo | servidor | — | — | Confirmación de novedades por su propio enlace. Nunca por casilla, R00 ni lista |
| `roadmap_feedback_submit` | futuro | — | — | — | Requiere funcionalidad y finalidad aprobadas; nunca texto en analítica |

Las confirmaciones llevan además `cohort_date`: el día local de la solicitud, para medir por cohortes.

## Dimensiones de campaña
`utm_source`, `utm_medium`, `utm_campaign` (las tres juntas o ninguna), `utm_content` y `utm_term`. Solo valores de la lista cerrada de `src/domain/analytics/campaigns.ts`, en minúsculas, dígitos y `_`.

| Fuente | Medio | Campaña | Contenido | Término |
|---|---|---|---|---|
| `youtube` | `organic_video`, `organic_community` | `roadmap_claude_code_2027` | `<video>_description` / `<video>_pinned`, con video ∈ `legacy_agents`, `legacy_app`, `legacy_frontend`, `legacy_context`, `legacy_install`, `legacy_tokens`, `v01` | `r00` |
| `email` | `owned` | `roadmap_claude_code_2027` | `t0_pdf` | `r00` |

- Alias de lectura: `utm_medium=organic` se lee como `organic_video`.
- Lo que no está en la lista: sin campaña (`unknown` en el reporte).
- Ejemplo (no publicado): `/recursos/roadmap?utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027&utm_content=legacy_agents_description&utm_term=r00`.
- No se ponen UTMs en enlaces internos ni en correos con enlaces de confirmación o de baja.
- Para agregar un video o una pieza: un PR que sume el código a la lista y actualice esta tabla.

## Columnas del reporte semanal (CSV)
`week_start, placement, video_id, youtube_views, arrivals_utm, arrivals_per_1000_views, sessions, roadmap_requests, roadmap_confirmed, roadmap_confirmation_rate, waitlist_requests, waitlist_confirmed, waitlist_confirmation_rate, cohort_status, marketing_opt_ins, guide_opens, pdf_download_clicks, kit_download_clicks, provider_accepted, delivery_errors, delivery_success, downloads_measured, qualified_leads, notes`

- `placement`: código de video (`legacy_agents`, `v01`…), `email_t0_pdf`, `unknown` o `total`.
- `arrivals_utm`: vistas de página con campaña. No son sesiones ni personas.
- `sessions`, `delivery_success`, `downloads_measured` y `qualified_leads` son siempre NA hoy.
- Opt-ins, guía, clics, cola y errores solo se informan en la fila `total`; no tienen campaña.
- Tasas como proporción (`0.250`). NA si el denominador es cero o la semana no tiene eventos.
