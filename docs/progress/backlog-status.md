# Estado del backlog

Fuente: `specs/backlog.md` del handoff. Estados: PENDIENTE · EN CURSO · EN REVISIÓN (esperando al propietario) · HECHO (con evidencia) · BLOQUEADO.

| ID | Estado | Evidencia / nota |
|---|---|---|
| DEV-01 | HECHO | Plan aprobado el 2026-12-14; ADR-0001 a 0004 |
| DEV-02 | HECHO | Revisado por el propietario; PR #1 mergeado ([informe](S05_DEV02_DEV03_resultados_setup.md)) |
| DEV-03 | HECHO | Revisado por el propietario; PR #2 mergeado; ADR-0005. Los controles HTTP de fichas y del sitemap pasan a DEV-06/07 |
| DEV-04 | HECHO | [Informe](S05_DEV04_resultados_design_system.md); ADR-0006; tracking aprobado por el propietario; PR #3 mergeado |
| DEV-05 | HECHO | [Informe](S05_DEV05_resultados_inicio_curso.md); ADR-0007; textos e ilustraciones aprobados por el propietario; PR #4 mergeado |
| DEV-06 | HECHO | [Informe](S05_DEV06_resultados_recursos.md); ADR-0008; temáticas del catálogo aprobadas por el propietario; PR #5 mergeado |
| DEV-07 | HECHO | [Informe](S05_DEV07_resultados_auxiliares_seo.md); ADR-0009; PR #6 mergeado. Legales en 404 hasta el gate Legal; indexación apagada hasta el gate Lanzamiento |
| DEV-08 | HECHO | [Informe](S05_DEV08_resultados_modelo_datos.md); ADR-0010; PR #7 mergeado. PostgreSQL 17 embebido para pruebas; sin Supabase real ni datos |
| DEV-09 | HECHO | [Informe](S05_DEV09_resultados_solicitudes.md); ADR-0011; PR #8 mergeado |
| DEV-10 | HECHO | [Informe](S05_DEV10_resultados_verificacion.md); ADR-0012; PR #9 mergeado. Correo fake; Resend apagado; captación sigue apagada por defecto |
| DEV-11 | HECHO | [Informe](S05_DEV11_resultados_entrega.md); ADR-0013; PR #10 mergeado. Entrega cerrada por defecto: R00 en borrador, manifiesto de entrega vacío |
| DEV-12 | HECHO | [Informe](S05_DEV12_resultados_preferencias.md); ADR-0014; PR #11 mergeado. Novedades apagadas por defecto (`MARKETING_ENABLED=false`); la baja funciona siempre que haya base |
| DEV-13 | HECHO | [Informe](S05_DEV13_resultados_analitica.md); ADR-0015; PR #12 mergeado. Analítica apagada por defecto (`ANALYTICS_ENABLED=false`); encenderla requiere el gate Legal |
| DEV-14 | EN REVISIÓN | [Informe](S05_DEV14_resultados_qa.md); ADR-0016. PASS: QA-01 a QA-10, QA-12 a QA-14 y QA-16 (QA-07 solo automático; QA-12 de laboratorio). BLOCKED: QA-11 (lector de pantalla) y QA-15 (usuarios). NOT RUN: QA-07 en dispositivos físicos |
| DEV-15 | EN CURSO | A0 y A1 hechas: [plan](../deployment/plan-staging.md), [diagnóstico del VPS](../deployment/diagnostico-vps.md), ADR-0018 propuesto. Trabajo local L1–L4 hecho (Access en el origen, release standalone, workflow manual). A2 hecha el 2026-12-16: staging privado en `academia.jonathanlif.com.ar` detrás de Access, verificado por el propietario con su login. A3 (base aislada) pendiente. Corrección de DEV-12 en PR #14 (ADR-0017) |
| DEV-16 y DEV-17 | PENDIENTE | Cada etapa requiere aprobación explícita |
| DEV-18 | FUERA DE ALCANCE | |
| DEV-19 | EN CURSO | Pedido del propietario fuera del backlog del handoff: más movimiento en el sitio. Prototipo revisado y aprobado («pasalo todo al sitio real»); implementado en la portada, los heroes y el cambio de página (ADR-0019). Estuvo en staging con la release `e7d649a7a540`; DEV-20 la reemplazó (`326a8aa8dfc3`). Falta que el propietario lo vea |
| DEV-20 | EN CURSO | Pedido del propietario: portada «todo animado», con scroll y robotitos para los agentes. Brillo de cobre que sigue al scroll, frase fija que se revela letra por letra, títulos animados, metodología por scroll y robotitos (ADR-0020; excepciones de marca aprobadas por el propietario). PR #19 mergeado (`326a8aa`); en staging desde 2026-12-16 (release `326a8aa8dfc3`, verificada: sha, manifiesto y 0 marcadores). Falta que el propietario lo vea |
| DEV-21 | EN CURSO | Pedido del propietario (2026-12-16): «Sobre mí» con su foto y los textos de su sitio (jonathanlif.com.ar), con el rol «especialista en automatización con IA» en lugar de Product Designer. Reemplaza al monograma «JL.» de ADR-0007: el propietario aportó el retrato (gate Visual para esta foto). Foto en WebP sin metadatos; cifras tal cual las publica él (+65K estudiantes, +19K suscriptores, +10K valoraciones). Cada mención de Udemy y YouTube en la biografía enlaza a su perfil en pestaña nueva (pedido del propietario, 2026-12-16); las etiquetas de las cifras van sin enlace. Son los únicos enlaces externos permitidos, con `noopener noreferrer`, y la prueba de enlaces los controla por lista. Cortes de línea revisados en todo el sitio: sin palabras sueltas al final de títulos y textos cortos, palabras cortas unidas a la siguiente en títulos y etiquetas (`keepShortWords`), «Claude Code:» / «De Cero a Experto» en dos líneas y el título de la portada siempre en dos líneas. PRs #21 a #24 mergeados (el #24: la cifra de niveles va como «4»); en staging desde 2026-12-16 (release `7ac5615328e9`, verificada). El primer intento de esa actualización volvió solo a la versión anterior: el chequeo de arranque esperaba 4 s y el arranque en frío tardó más; ahora espera hasta 30 s, y el reintento arrancó en 1 s. Falta que el propietario lo vea |
