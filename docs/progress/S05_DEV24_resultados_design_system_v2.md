# Resultado DEV-24: design system nuevo

**Fecha:** 2026-12-18. **Rama:** `feat/DEV-24-design-system`. **Decisiones:** [ADR-0027](../decisions/ADR-0027-design-system-v2.md).

## Qué se hizo
- **Base:** colores, letras (Lexend, Inter y JetBrains Mono), radios, sombras y espacios en `src/styles/tokens.css`. Se eliminaron la paleta de cobre y las superficies oscuras.
- **Portada:** las mismas secciones y textos, con las piezas nuevas. El brillo y la frase fija siguen, con los colores nuevos.
- **Gráficos:** seis escenas de ventana oscura y una cascada (`src/components/art/`). Reemplazan a la terminal animada, las ilustraciones y los robotitos.
- **Resto del sitio:** curso, biblioteca, ficha, ayuda, legales, 404, formularios, correos y laboratorio.
- **Portada de R03** con la marca nueva. El ZIP no cambió (mismo SHA-256).

## Pruebas
| Prueba | Resultado |
|---|---|
| `npm run check` en `f653171` | PASS: 334 unitarias, 117 de base, build, artefactos, los cuatro smokes, 297 de navegador (3 omitidas) y 1050 en los otros navegadores (32 omitidas) |
| Después de incluir el grano en el CSS | PASS: lint, tipos, 334 unitarias, build, artefactos, smoke HTTP y 196 de navegador del build de producción. El CI del PR #64 corrió el resto, también en PASS. Los otros navegadores (Firefox, WebKit y celulares simulados) NO se repitieron después de este último cambio |
| Contraste de cada texto sobre cada fondo, incluidos el brillo y los marcos | PASS: mínimo 4,7 |
| Rendimiento ([detalle](evidence/dev-24/perf.md)) | 100 en las cuatro páginas, en celular y escritorio |
| Correos | Revisados en HTML, sin enviar ninguno |
| Celulares físicos y lector de pantalla | NOT RUN: siguen pendientes (QA-07 y QA-11) |

Las omitidas ya estaban así antes de este ticket. Las 3 son de analítica del navegador, que el build por defecto no incluye. Las 32 son recorridos con teclado y mouse que se saltean en algunos de los otros navegadores; en Chromium corren y pasan.

## Rendimiento contra DEV-23
El puntaje sigue en 100. En la portada en celular, lo más grande de la pantalla tarda **1,9 s** en verse, contra 0,8 s antes (simulación de red lenta). Ahora lo que se mide es el marco con textura del inicio; antes era el título. Está dentro de lo recomendado (2,5 s). Las otras páginas no cambiaron de forma apreciable.

## Defectos encontrados y corregidos
- **La frase fija no terminaba de revelarse.** Con el hero más alto, se soltaba antes de completarse. El avance se mide ahora desde que se fija.
- La cascada desbordaba 125 px en celular.
- El grano del marco llegaba tarde como archivo aparte y bajaba la portada a 99. Va dentro del CSS.

## Pruebas que cambiaron
Siete, porque cambió lo pedido. Están una por una en el ADR-0027.

## Staging (2026-12-18)
Aprobado por el propietario («si»), junto con el merge del PR #64. Release `0b0cea50baaa`; producción no se tocó (sigue en `2f7bd91886d9`).

| Paso | Resultado |
|---|---|
| Paquete del workflow, verificado en local | SHA-256 OK; manifiesto con 2361 archivos, 0 distintos; 47 marcadores privados y 0 hallazgos |
| Copia previa de la base de staging | PASS |
| Cambio y arranque | 2 s; 403 sin credencial; vigía OK; 0 errores |
| Comprobación con los archivos del servidor, en un proceso temporal | PASS: páginas, textos, letra nueva, sin colores anteriores, descarga de R03 con el mismo SHA-256 y 404 en lo no publicado |
| Línea base | Las 24 webs del VPS con los mismos códigos; los mismos servicios activos; 0 unidades fallidas |

Se borró del servidor `e882cc3f8e9b`. Se conservan `2f7bd91886d9` (para volver atrás en staging) y `80e7312e07de` (para volver atrás en producción).

## Producción (2026-12-18)
Aprobada por el propietario («si»). Misma release `0b0cea50baaa`, sin reinstalar y sin cambios de configuración.

| Paso | Resultado |
|---|---|
| Copia previa de la base de producción | PASS |
| Manifiesto en el servidor | 2361 archivos, 0 distintos |
| Cambio y arranque | 3 s; 200; vigía OK; 0 errores |
| Comprobación desde internet | PASS: 34 de 34 (páginas, 404 en lo no publicado, textos legales, sitemap y descarga de R03 con el mismo SHA-256) |
| Archivos con caché | La portada de R03 y los íconos que entrega Cloudflare son los nuevos |
| Capturas de inicio, curso, recursos y ficha en 1440 y 390 | Revisadas; sin desborde horizontal |
| Línea base | Las 24 webs del VPS con los mismos códigos y los mismos servicios activos |

**Volver atrás:** `current-production` a `2f7bd91886d9` y reinicio (runbook §4).

## Pendiente
- Celulares físicos y lector de pantalla: NOT RUN (QA-07 y QA-11).
