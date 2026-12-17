# Resultado DEV-22, etapa 1: prototipo de Motion Design V2 en el laboratorio

**Fecha:** 2026-12-17. **Rama:** `feat/DEV-22-motion-v2-prototipo`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `c6894b8`. El propietario pasó el PDF «Jonylif Academy — Motion Design V2» («sobre las mejoras de diseño hay que hacer grandes cambios»). El PDF no se copia al repo.

Eligió, con opciones (ADR-0024):
- prototipo primero;
- demos con scroll y botones;
- sumar GSAP;
- contadores una vez.

No se tocó la portada real, el VPS, Cloudflare ni staging.

## Qué se hizo
El detalle está en [ADR-0024](../decisions/ADR-0024-motion-v2.md).

| Etapa del PDF | Qué hay en `/laboratorio/motion-v2` |
|---|---|
| S00 Línea de base | Lighthouse de la portada actual: [linea-de-base-perf.md](evidence/dev-22/linea-de-base-perf.md). Inicio móvil: 98, LCP 927 ms, CLS 0, TBT 164 ms, JS 158,7 KiB. Escritorio: 100, LCP 270 ms. |
| S02 Sistema de motion | GSAP 3.15.1. `useScene` con tres casos (escritorio, móvil y «reducir movimiento») y limpieza al desmontar. Cuatro tokens de duración nuevos y `enterOnce`. |
| S03 Puente | El brillo baja de intensidad cuando sube la formación. Hero y frase fija sin cambios. |
| S04 Formación | Los bloques isométricos se despiezan, se marcan 4 → 11 → 55 y se rearman. La escena queda fija unas dos pantallas en escritorio. |
| S05 Resultados | Tres demos con pasos, botones y anuncio: reserva con botones reales y error si falta el horario, robotitos con una vuelta de revisión de Critic, y automatización con un error que vuelve y un control final. |
| S06 Metodología | Interfaz fija que pasa de esquema a componentes, a pruebas y al proyecto integrador previsto. En móvil, un visual por paso. |
| S07 Instructor y FAQ | Retrato con máscara y algo de profundidad, biografía en grupos y cifras que suben una vez. FAQ con apertura breve. |
| S08 Cierre y pie | Un punto que se abre en anillos, retícula, nodos y una interfaz, con CTA magnético solo con puntero fino. El pie es oscuro, sin salto. |
| S09/S10 Móvil y QA | Sin escenas fijas ni desborde en móvil. Pruebas E2E en los tres motores. |

Capturas para la revisión, en [evidence/dev-22](evidence/dev-22/):
- escritorio de 1440 px: de `01` a `13`;
- móvil de 390 px: `14` y `15`.

**Componentes existentes tocados, sin cambio en el sitio:**
- `Stats` suma `count`, apagado por defecto.
- `InstructorSection` suma `fade` y `countStats`; por defecto queda igual que hoy.
- `AgentRobots` exporta `Robot` y `ROBOTS`.
- `motion-v2.css` se importa en `globals.css`. Sus clases `mv2-*` solo existen en el laboratorio. La regla del pie solo aplica con `.mv2-stage`.

## Pruebas
| Prueba | Resultado |
|---|---|
| `npm run lint` | PASS |
| `npm run check:secrets` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS (334) |
| `npm run test:db` | PASS (117) |
| `npm run build` | PASS. GSAP no aparece en ningún archivo de `.next/static`: la portada no lo carga. |
| `check:artifacts` y los cuatro smokes | PASS |
| `npm run test:e2e` | PASS: 275, 3 omitidas. Incluye las 11 nuevas del laboratorio. |
| `npm run test:e2e:cross` | 947 PASS, 24 omitidas por diseño y **1 FAIL**. |
| Spec nueva `tests/e2e/lab/motion-v2.spec.ts` | PASS en Chromium, Firefox y WebKit (33 de 33) |
| Recorrido manual con Playwright | PASS: escritorio de 1440 px y móvil de 390 px, con y sin «reducir movimiento» |
| Rendimiento de las escenas | NOT RUN: el laboratorio solo corre en `next dev`. Se mide en la etapa 2, sobre el build de producción y contra la línea de base. |
| Lector de pantalla real y dispositivos físicos | NOT RUN |

**La falla de la suite cruzada:** `capture-mobile-webkit › novedades › BE-16/17 recorrido completo`. Superó el límite de 30 s (31,6 s) durante la corrida completa. No toca nada de este cambio: es el flujo de novedades, sobre el build de producción, que no usa GSAP ni las escenas. Corrida aislada tres veces, pasó 3 de 3, en unos 12 s cada vez. Se registra como lentitud por carga de la máquina, no como defecto.

**Ajuste de una prueba nueva:** la primera versión de «Repetir dura menos de 5 s» medía desde el test. Sumaba el clic y el sondeo de `next dev` y dio 5,25 s en WebKit. Ahora mide en la página, del primer paso al último. La demo no cambió: 4 pasos de 900 ms, unos 3,6 s.

## Decisiones y desvíos del PDF
- **Sticky en lugar del *pin* de GSAP:** el PDF sugería pinning. `sticky` da lo mismo sin reescribir el DOM de React ni interceptar el scroll.
- **El CTA de la formación queda siempre visible.** No aparece al final de la escena, para no dejar un botón invisible que se pueda enfocar.
- **Cierre sin brillo:** el PDF pedía recuperar la atmósfera del hero, pero el brillo de cobre es una excepción de marca solo para la portada (ADR-0020). El cierre usa retícula y cobre. Si el propietario quiere el brillo también ahí, hace falta su aprobación.
- **Paleta del PDF:** es aproximada; se usan los tokens existentes.

## Defectos encontrados y corregidos en la rama
- Clave duplicada en la lista de pasos de la automatización: había dos pasos «Verificación».
- En móvil, el visual de cada demo quedaba debajo de los pasos y no se veía mientras cambiaban. Ahora el DOM va en el orden título → visual → pasos, que es también el orden del teclado. En escritorio se ubica con áreas de grilla.
- En la formación, los bloques tapaban el título del SVG y se salían del marco. Se ajustó la separación y la ilustración recorta lo que sobra.

## Gates pendientes
- **El OK del propietario al prototipo** (gate Visual de DEV-22). Para verlo: `npm run dev` y `http://localhost:3000/laboratorio/motion-v2`, o las capturas.
- Los puntos a afinar con él:
  - la intensidad del despiece de la formación, hoy sutil;
  - el largo total: unas siete pantallas más en escritorio;
  - el brillo en el cierre.

## Siguiente
Etapa 2, con su OK:
1. Pasar escena por escena a `src/app/page.tsx`.
2. Decidir si `HomeScroll` migra a `useScene`.
3. Actualizar `tests/e2e/prod/movimiento.spec.ts`.
4. Medir con `perf:lab` contra la línea de base.

Sin despliegue a staging sin su aprobación.

---

# Etapa 2: la portada (2026-12-17)

**Rama:** `feat/DEV-22-portada`. **Pedido:** «por ahora dejemosla asi, pasala a produccion asi ya queda la web con los cambios». Producción está cerrada (Access, mantenimiento y gate A4), así que el propietario eligió **staging**.

## Qué cambió
- `src/app/page.tsx`: formación con `ProgramAssembly`; resultados con `ResultsDemos`; metodología con `MethodScene`; instructor dentro de `InstructorScene`, con cifras; FAQ con `mv2-faq`; cierre con `ClosingScene`; `HomeBridge` sobre el brillo.
- Se borraron el laboratorio `motion-v2`, su prueba, `MethodSteps` y `DrawIllustration`: ninguna página los usa.
- `tests/e2e/prod/movimiento.spec.ts`: salen las pruebas de las tarjetas que aparecían, de la metodología con barra y de la ilustración que se dibujaba, porque esas piezas ya no están en la portada. Entran las 11 del prototipo, ahora sobre el build de producción. La de los robotitos pasa al curso.

## Pruebas
| Prueba | Resultado |
|---|---|
| `tests/e2e/prod/movimiento.spec.ts` | PASS (17) |
| `npm run perf:lab -- --runs 3` | Inicio móvil 95 (95–98), LCP 932 ms, CLS 0, TBT 235 ms, JS 206,6 KiB. Escritorio 100. [perf-portada-v2.md](evidence/dev-22/perf-portada-v2.md) |
| `npm run check` | Ver el cierre abajo |

Contra la línea de base, el móvil pierde 3 puntos de Lighthouse por el TBT (+71 ms) y por los +48 KiB de GSAP. LCP y CLS no cambian.

## Defectos encontrados por `npm run check` y corregidos
- **«Sobre mí» desde otra página no llegaba al instructor.** El navegador saltaba al ancla y, al armarse, las escenas fijas estiraban la página. El instructor quedaba más abajo. Ahora `useScene` vuelve a alinear el ancla una vez, en el cuadro siguiente al montaje, y no se mueve si después cambia el tamaño de la ventana.
- **La prueba de las cifras del instructor** (DEV-21) leía el texto crudo del `dd`. Ahí ahora conviven el valor para lectores y el número que cuenta (`+65K+0K`). Se ajustó para comprobar las dos cosas:
  - lo que se lee es «+65K / +19K / +10K» y la parte que cuenta va oculta para lectores;
  - al llegar a la sección, el número visible termina en el mismo valor.

  Es el cambio de comportamiento aprobado (contadores una vez), no una falla tapada.
