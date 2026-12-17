# Resultado DEV-23, etapa 1: tres direcciones para la landing (Taste Skill y UI UX Pro Max)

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

Capturas en [evidence/dev-23](evidence/dev-23/):
- `a-`, `b-` y `c-1440-<sección>.png`, de escritorio;
- tres de móvil de 390 px.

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

## Gates pendientes
- **Que el propietario elija** A, B, C o una mezcla.

## Siguiente
Con su elección, la etapa 2:
1. pasar la dirección a `src/app/page.tsx`;
2. retirar Motion V2 (laboratorio, escenas, `motion-v2.css` y GSAP si queda sin uso) y este laboratorio;
3. actualizar `tests/e2e/prod/movimiento.spec.ts` y `pages.spec.ts`;
4. medir con `perf:lab` contra la línea de base;
5. `npm run check` y PR.
