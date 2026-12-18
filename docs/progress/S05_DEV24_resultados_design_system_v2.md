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

## Gates pendientes
- Que el propietario revise el resto de las páginas.
- Merge, staging y producción, cada uno con su OK.
