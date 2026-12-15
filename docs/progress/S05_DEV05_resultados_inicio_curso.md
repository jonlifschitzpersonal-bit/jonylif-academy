# Resultado DEV-05 — Inicio y curso

**Fecha:** 2026-12-14 · **Rama:** `feat/DEV-05-home-curso` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `df9900a`, con DEV-04 mergeado y el tracking aprobado por el propietario. No se agregaron dependencias.

## Qué se implementó
- **Inicio `/`:** hero, primera formación (cifras previstas y portada), resultados, metodología, instructor (ancla `#sobre-mi`), FAQ y CTA final. Sigue el orden del prototipo, sin el bloque de recursos (ADR-0007 §3).
- **Curso `/curso/claude-code`:** migas, hero con estado «Formación en preparación» y cifras, resultados, proyecto integrador (AI Product Studio), programa, qué incluye, requisitos, instructor, FAQ y lista de espera informativa (ADR-0007 §4).
- **Programa:** 4 niveles y 11 módulos con los nombres del programa académico vigente. Acordeón por teclado y botón para mostrar u ocultar todo; la numeración coincide con M01–M11 (ADR-0007 §8).
- **Componentes nuevos:**
  - `EditorialSection` (con eyebrow numerado según el orden real de las secciones), `FeatureCards`, `InstructorSection` y `FaqSection`.
  - `Illustration` y `ProgramAccordion` / `ProgramToggle`.
  - `Hero` ahora acepta `illustration`, `badge` y `children`.
- **Navegación:** «Formación» y «Sobre mí» en el header, y «Formación» en el footer (ADR-0007 §5).
- **Diagnóstico de entorno:** pasó de `/` al laboratorio local.

## Comandos y resultados
| Comando | Exit | Resultado |
|---|---|---|
| `npm run lint` | 0 | 0 errores |
| `npm run typecheck` | 0 | sin errores |
| `npm test` (Vitest) | 0 | 76/76, incluida la comparación con el programa académico, que corre en local |
| `npm run build` | 0 | `/`, `/_not-found`, `/curso/claude-code` e `/icon.svg`, todas estáticas; no aparece `/laboratorio` |
| `npm run check:artifacts` | 0 | 237 archivos y 52 marcadores, sin hallazgos (ver D-01) |
| `npm run smoke` | 0 | `/` y `/curso/claude-code` 200; `/no-existe`, `/recursos/borrador-inexistente` y `/laboratorio` 404; todas con noindex |
| `npm run test:e2e` (Playwright, Chromium) | 0 | **61/61** |

**Regresión final:** después de borrar `node_modules`, `.next` y `test-results`: `npm ci` (exit 0, 0 vulnerabilidades) y `npm run check` (exit 0). Puertos 3100, 3110 y 3210 libres al terminar, y no se generó `AGENTS.md`.

## Cobertura E2E nueva (`tests/e2e/prod/pages.spec.ts` y `layout.spec.ts`)
- **Inicio y curso:**
  - HTTP 200 y un solo H1.
  - Sin pedidos a terceros ni errores de consola.
  - 6 anchos sin overflow horizontal.
  - axe WCAG 2.1 A/AA a 390 y 1440 px.
  - Jerarquía de encabezados sin saltos.
- **Enlaces:** todos los internos responden 200, cada ancla existe y no hay enlaces externos.
- **Contenido prohibido:** las páginas no contienen compra, precio, años, monedas, urgencia, testimonios ni notas internas del prototipo («Borrador interno», «R00», «Registro simulado», «pendiente de incorporar»).
- **Inicio:**
  - Orden de los H2 y numeración de eyebrows 02–07.
  - El CTA lleva al curso.
  - Las cifras son el programa previsto.
  - No hay bloque ni pregunta sobre recursos.
  - «Sobre mí» desde otra ruta lleva a la sección del instructor.
- **Curso:**
  - Estado en preparación.
  - Sin `form`, `input`, botones ni enlaces de lista de espera.
  - Programa con 4 niveles y 11 módulos, numeración 1/4/7/9.
  - Mostrar/ocultar todo funciona, y Enter/Espacio abren y cierran un nivel sin perder el foco.
  - CTA hacia `#programa`, con atrás, adelante y refresh.
  - A 320 px los módulos no se cortan.
- **Header:** solo «Formación» y «Sobre mí»; sin lista de espera ni recursos.

## Revisión visual contra el prototipo
Capturas en `docs/progress/evidence/dev-05/`: inicio y curso a 390 y 1440 px.
- **Igual al prototipo:** jerarquía, orden, superficies claras y oscuras, tarjetas e ilustraciones.
- **Diferencias intencionales:**
  - Faltan el CTA y el bloque de recursos.
  - La lista de espera es un panel informativo.
  - Se quitó la nota interna del retrato.
  - La firma «J.A. / 2027» y el play de la figura «clases» no aparecen (ADR-0007 §7).
- **Corte de línea de los títulos:** es distinto porque la fuente real es más angosta que la de reemplazo que usaban las capturas (V-01, ya aprobado).

## Defectos encontrados y corregidos
| ID | Severidad | Defecto | Corrección |
|---|---|---|---|
| D-01 | Alta | `check:artifacts` detectó el nombre del archivo interno del prototipo en un source map del servidor, por un comentario en `illustrations.ts` | Se corrigió el comentario, no el escáner; el nuevo escaneo quedó limpio |
| D-02 | Media | La figura «clases» mostraba un botón de play, prohibido por P02 §5.2 | Play reemplazado por líneas de contenido; hay un test de regresión |
| D-03 | Baja | El título del panel «Unirme a la lista de espera» parecía una acción sin destino | Cambiado a «Lista de espera en preparación» |
| T-01 | — | El test de años coincidía con el `2000` de `xmlns` y el de polígonos alcanzaba a las figuras isométricas | Los tests se acotaron al texto visible y a la figura «clases»; los defectos eran de los tests, no del producto |

## Pendiente de aprobación
- **Textos nuevos (ADR-0007 §4):** el panel de la lista de espera y la línea del proyecto integrador en el curso.
- **Cambios a las ilustraciones (ADR-0007 §7c y §7d).**
- **Ancla `#sobre-mi`:** «Sobre mí» queda habilitado con el monograma provisional, porque el retrato real depende del gate Visual.

## Fuera de alcance o no ejecutado
- **NOT RUN, DEV-14:** lector de pantalla, zoom 200/400 %, Safari, Firefox y dispositivos físicos.
- **DEV-07:** canonical, Open Graph, sitemap y robots definitivos.
- **DEV-06:** bloque de recursos del inicio.
- **DEV-09:** formulario de lista de espera.

## Gates
- **Siguen pendientes:** Visual (retrato y logo final), Captación, Legal y Lanzamiento. DEV-05 no cambia ninguno.

## Siguiente ticket
DEV-06: biblioteca, fichas y roadmap, solo con la proyección pública (hoy vacía) y fixtures sintéticos en pruebas.
