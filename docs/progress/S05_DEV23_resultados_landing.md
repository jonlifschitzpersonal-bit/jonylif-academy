# Resultado DEV-23: la landing repensada con Taste Skill y UI UX Pro Max

**Fecha:** 2026-12-17. **Rama:** `feat/DEV-23-landing`. **Sesión:** única, sin equipos ni subagentes. **Decisiones:** [ADR-0025](../decisions/ADR-0025-landing-skills.md).

## Punto de partida
El propietario vio Motion Design V2 en la portada y no le gustó. Quedan el hero y la frase fija; el resto se repiensa, sin ilustraciones por ahora. Pidió usar solo Taste Skill y UI UX Pro Max. El PR #51 se cerró sin mergear.

## Qué se hizo
- **Skills instaladas a nivel de usuario,** fuera del repo, después de leer su código. Detalle en el ADR-0025.
- **UI UX Pro Max:**
  - el estilo «Minimalism & Swiss»;
  - tres patrones de landing (minimal de una columna, demo de producto, recorrido por capítulos);
  - las reglas de UX.

  Se descartaron su paleta, su tipografía infantil y el patrón con testimonios.
- **Taste Skill:**
  - la clasificación `software`;
  - las reglas de pantalla, títulos, botones y pies de imagen;
  - su revisor en 1440 y 390.

  Se descartaron sus paletas, fuentes, fotos de stock y efectos.
- **`/laboratorio/landing`,** que existe solo en `next dev`. Lleva el selector A / B / C y el hero y la frase fija reales:
  - **A · Índice editorial:** números grandes, el programa como índice, la metodología en cuatro columnas y los resultados en filas.
  - **B · Producto en pantalla:** el programa como archivo `programa.md`, resultados con diff, agentes y automatización, y `npm test` junto a la metodología.
  - **C · Recorrido:** el programa como línea de avance, la metodología en una fila, terminales chicas en resultados, e instructor y FAQ lado a lado.
- Solo textos aprobados de `src/content/academy.ts` y de la página del curso, como «Un camino claro. Paso a paso.» y el resumen del programa. Las ventanas de código dicen «Ejemplo» en su barra.

Las capturas de las tres direcciones quedaron en el commit `d986e15`. Las de la portada final están en la etapa 2.

## Pruebas
| Prueba | Resultado |
|---|---|
| `tsc`, `eslint` | PASS |
| `npm test` | PASS (334) |
| `npm run build` y `check:artifacts` | PASS: el laboratorio no entra al build |
| `tests/e2e/lab/landing.spec.ts` | PASS (12): axe en 390 y 1440, sin desborde, «reducir movimiento», sin JavaScript, anclas y enlaces |
| Revisor de Taste (`consistency.mjs --quick --widths 1440,390`) | FAIL de las secciones nuevas: `main` 53 → A 43, B 39, C 36 (ver abajo) |
| `npm run check` completo | NOT RUN: es un laboratorio. Corre cuando la dirección elegida pase a la portada |
| Rendimiento | NOT RUN: el laboratorio solo existe en `next dev`. Se mide en la portada |

**Lo que queda del revisor de Taste, y por qué:**
- **`container-edges`, `row-lines`, parte de `split-pair`:** Taste mide el contenedor con sus propios márgenes (96 px). El sitio usa `--gutter` de 48 px dentro de 1248 px, o sea 144 px. Es una diferencia de sistema, no un desalineado.
- **`one-section` en la formación:** la frase fija (sticky de 306vh con margen negativo) se cruza con la primera sección. La frase no se toca.
- **`copy-headings` y `copy-actions`:** títulos aprobados que no nombran un objeto («Un camino claro. Paso a paso.») y la flecha del botón. Son textos aprobados y no se cambian sin el propietario.
- **`off-grid` y `stagger` en C y B:** los marcadores de la línea de avance salen del borde a propósito.
- Ya no hay «scroll-reveal» (15 en `main`), y se arreglaron los que eran reales:
  - un texto pisado en A;
  - títulos `h3` más grandes que el `h2`;
  - la foto del instructor a la izquierda;
  - filas desfasadas.

## Defectos encontrados y corregidos en la rama
- Los títulos se partían en cuatro líneas (ancho máximo en `ch` del contenedor) y las secciones se pasaban de una pantalla.
- En la dirección A, un `<dl>` tenía el valor antes que la etiqueta. Era HTML inválido para lectores de pantalla.
- «Comprueba» se pisaba con «Construye» en 1440 (lo marcó `overlap-text`).

## Gates pendientes (etapa 1)
- **Que el propietario elija** A, B, C o una mezcla. Resuelto: eligió la A (etapa 2).

## Siguiente (plan de la etapa 2, hecho abajo)
Con su elección, la etapa 2:
1. pasar la dirección a `src/app/page.tsx`;
2. retirar Motion V2 (laboratorio, escenas, `motion-v2.css` y GSAP si queda sin uso) y este laboratorio;
3. actualizar `tests/e2e/prod/movimiento.spec.ts` y `pages.spec.ts`;
4. medir con `perf:lab` contra la línea de base;
5. `npm run check` y PR.

---

# Etapa 2: la dirección A en la portada

**Pedido del propietario (2026-12-17):** «Vamos con la A, la primera». También: «se repite mucho la palabra agentes, más que nada en el plan del curso». Se revisó el «Temario visible» del programa académico (`../jonylif-academy/00_estrategia/02_programa_academico_claude_code.md` §2.1). En el programa, «agentes» aparecía 8 veces: en 3 niveles y 5 módulos. El propietario aprobó los títulos nuevos (ADR-0025, etapa 2). Ahora queda en M03 y M04.

## Qué cambió
| Antes | Ahora |
|---|---|
| Nivel 01 · Primeros pasos y tus primeros agentes | Primeros pasos con Claude Code |
| Nivel 02 · Equipos de agentes y mejores resultados | Trabajo en equipo y mejores resultados |
| Nivel 03 · Agentes confiables y medibles | Resultados confiables y medibles |
| Nivel 04 · Aplicaciones y proyecto final | Aplicaciones, automatización y proyecto final (el del programa) |
| M04 · Construye equipos de agentes | Coordina varios agentes |
| M06 · Crea agentes que se corrigen solos | Haz que el trabajo se corrija solo |
| M07 · Consigue agentes más confiables | Haz tu sistema más confiable |
| M08 · Mide y mejora tus agentes | Mide y mejora los resultados |

- **La portada:** después del hero y la frase fija van las secciones de la A (`src/components/home/HomeSections.tsx`, `src/styles/home.css`).
- **Se retiró:**
  - los laboratorios `landing` y `motion-v2`;
  - las escenas de Motion V2 y GSAP;
  - `DrawIllustration`, `MethodSteps`, las entradas `data-fade`, el zoom y el contador de cifras.

  Los robotitos siguen en la página del curso.
- **Correcciones al pasarla a producción:**
  - las cifras del instructor se desbordaban a 320 px con el espaciado de texto ampliado (WCAG 1.4.12): ahora bajan de línea si no entran;
  - la foto se estiraba en tableta: ahora tiene un máximo de 520 px.

## Pruebas (etapa 2)
| Prueba | Resultado |
|---|---|
| `tsc`, `eslint` | PASS |
| `npm test` | PASS (334). La prueba contra el programa académico lista los 4 renombres como excepciones |
| `npm run build` | PASS |
| E2E `prod` (162) | PASS 162/163. La de analítica apagada se pasó de tiempo con la corrida completa y pasa 3/3 sola (carga) |
| Pruebas nuevas o cambiadas | `pages.spec.ts`: orden nuevo, el programa como índice con «agentes» solo en M03 y M04, secciones de pantallas enteras y «Ver programa». `movimiento.spec.ts`: después de la frase nada aparece ni se mueve; los robotitos se prueban en el curso |
| `perf:lab` | PASS. Portada en móvil: puntaje 98 → 100, LCP 927 → 779 ms, TBT 164 → 43 ms, JS 158,7 → 153,2 KiB ([perf.md](evidence/dev-23/perf.md)) |
| Revisor de Taste (5 anchos) | La foto estirada, corregida. Lo que queda se explica en ADR-0025 |
| `npm run check` completo | Lint, secretos, tipos, unitarias (334), base (117), build, artefactos, smokes y E2E (264): PASS. Cross: 925 de 926. La que falló, `capture-webkit` novedades «sin casilla», se pasó de tiempo (32 s) con la carga y pasa 3/3 sola (3,5 s): es la misma inestabilidad de carga anotada en DEV-22. Una prueba de navegación que leía el ancla «Sobre mí» en `page.tsx` ahora la sigue hasta `HomeSections` |

Capturas en [evidence/dev-23](evidence/dev-23/): `inicio-1440-<sección>.png` y `inicio-390-<sección>.png`.

## Versión final (2026-12-17)
El propietario dio la landing por terminada («ya está lista»). En el modo de iteración rápida no quedaron cambios de código, así que valen el `npm run check` y el `perf:lab` de arriba y el CI `verify` del PR #52 (SUCCESS).

## Títulos y staging (2026-12-17)
Pedido del propietario («si» a subir a staging y actualizar los títulos).

- **Títulos en el paquete de referencia:** los ocho títulos renombrados (ADR-0025) se reemplazaron en el programa académico (`00_estrategia/02_programa_academico_claude_code.md`, 13 apariciones) y en las fuentes de R00 (`02_roadmap_gratuito/El_roadmap_de_Claude_Code_2027.html`, 17, y `S02_P02_contenido_roadmap_gratuito.md`, 17). Los originales quedaron copiados en la carpeta de operaciones local. La prueba que compara los títulos con el programa ya no tiene excepciones.
- **No se tocaron**, a propósito:
  - el handoff S04_P05, que se conserva íntegro;
  - la copia de R00 en la release interna S03 v0.1.0, porque su SHA-256 está en el catálogo privado;
  - el PDF de R00, que hay que volver a generar desde el HTML cuando R00 se prepare para publicarse;
  - los documentos de estrategia, marca y diseño de S01–S04, que son antecedentes.
- **Staging:** release `e61f28c9316a` (`main` con los PR #52 y #53), del workflow manual. En local: SHA-256 OK, 2360 archivos iguales al manifiesto y 0 hallazgos con los 53 marcadores en lo que se sirve (`.next` y `public`). El mismo escaneo sobre toda la release marca «El roadmap de Claude Code» en `src/server/email/templates.ts`: es el nombre de R00 en la plantilla del correo de entrega, código de servidor que no se sirve, y ya estaba en la release anterior (`f1b167c9abcf`). Copia previa de la base (`backup.run`), sin migraciones. Arrancó en 1 s; producción sigue en `82ab4b33d46c`. Después: 403 sin credencial en `/`, `/curso`, una ruta inexistente y una descarga; procesador de correos sin errores; 0 errores en el registro del servicio. Los 24 sitios y los servicios del VPS respondieron igual antes y después.

**Recorrido del propietario en staging (2026-12-17):** «ya recorrí la landing y está perfecto».

## Gates pendientes
- Volver a generar el PDF de R00 cuando se prepare para publicarse.
