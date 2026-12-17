# ADR-0024 — Motion Design V2: GSAP, escenas por scroll, demos y contadores

- **Fecha:** 2026-12-17 · **Estado:** etapa 1 (prototipo en el laboratorio) implementada; falta el OK del propietario para pasarla a la portada · **Ticket:** DEV-22, pedido del propietario fuera del backlog del handoff
- **Reemplaza en parte a:** [ADR-0019](ADR-0019-movimiento.md), en «sin librerías nuevas» y en «ni contadores»; y a [ADR-0020](ADR-0020-scroll-portada.md), en «sin librerías nuevas». El resto de las dos sigue vigente, incluidas las excepciones de marca del brillo y los robotitos.

## Contexto
El propietario pasó el documento «Jonylif Academy — Motion Design V2» (PDF de dirección creativa, diciembre 2026; no se copia al repo porque el remoto es público) y pidió «grandes cambios». El documento propone pasar de «una landing animada» a «una experiencia que se descubre»: conservar el hero y la frase fija, y convertir cada sección en una escena con propósito (enseñar, demostrar, dar confianza o llevar al siguiente paso). Prioriza formación, resultados, metodología y cierre.

## Decisiones del propietario (2026-12-17)
Se le preguntó, con opciones, y eligió:
1. **Proceso: «Primero un prototipo».** Las escenas se arman en el laboratorio (solo `next dev`) y se pasan a la portada recién con su OK.
2. **Demos de resultados: «Scroll + botones».** Avanzan con el scroll y además tienen botones reales (anterior, siguiente, repetir) con anuncio accesible. Sin API ni reserva real.
3. **Librerías: «Sumar GSAP».** GSAP + ScrollTrigger para las escenas.
4. **Contadores: «Sí, una vez».** Las cifras del instructor suben una sola vez al entrar.

## Qué se hizo (etapa 1)
**Dependencia:** `gsap` 3.15.1, fijada. Licencia «Standard no-charge» de GSAP (gratuita también para uso comercial; **no** es MIT ni de código abierto): no permite usarla en una herramienta que compita con Webflow, que no es el caso. Va empaquetada con el sitio, desde el propio origen: no cambia la política de contenido.

**Sistema de movimiento** (`src/components/motion/scene.ts`, `tokens.ts`)
- `useScene(ref, build)`: una sola primitiva. Registra ScrollTrigger una vez, arma cada escena dentro de `gsap.matchMedia` con tres casos (escritorio con movimiento, móvil con movimiento, «reducir movimiento») y deshace todo al desmontar o al cambiar de caso. Marca la raíz con `data-scene`.
- Las escenas fijas usan `position: sticky` y no el *pin* de GSAP: no se reescribe el DOM de React y el scroll no se intercepta. Su altura extra depende de `data-scene="desktop"`, así que sin JavaScript o en móvil son bloques normales.
- Tokens nuevos en `tokens.css`: `--dur-micro` (180 ms), `--dur-component` (320 ms), `--dur-reveal` (600 ms) y `--stagger` (60 ms), según el sistema de motion del documento. `tokens.ts` los lee para GSAP.
- `enterOnce`: aparecer una vez al entrar; si ya estaba a la vista al cargar, no se toca.

**Escenas del prototipo** (`/laboratorio/motion-v2`, componentes en `src/components/motion/scenes/`)
- **Puente** (`HomeBridge`): al subir el panel de la formación, el brillo baja de intensidad. Hero y frase sin cambios.
- **Formación** (`ProgramAssembly`): los tres bloques isométricos de la ilustración se despiezan, se desplazan mientras se marcan 4 → 11 → 55 y se rearman. Fija unas dos pantallas en escritorio.
- **Resultados** (`ResultsDemos`, `DemoScene`): tres escenas con título y pasos a la izquierda y el visual a la derecha:
  - una mini aplicación de reservas con botones reales (fecha, horario, confirmar, error si falta el horario), que no guarda nada;
  - los robotitos de ADR-0020 con turnos: Critic detecta un problema de ejemplo, lo devuelve a UI y aprueba;
  - una automatización en la que una ficha recorre Entrada → Proceso → Verificación, con un error que vuelve y un control final.
  Los estados se dicen con texto e ícono, no solo con color. Los botones aparecen solo con JavaScript; al usarlos, la demo deja de seguir al scroll y anuncia cada paso. «Repetir» recorre los pasos en menos de 5 s (WCAG 2.2.2).
- **Metodología** (`MethodScene`): la interfaz de reservas queda fija y cambia por paso: esquema, componentes, pruebas y el proyecto integrador previsto. En móvil, cada paso lleva su propio visual.
- **Instructor** (`InstructorScene`): retrato que se descubre con una máscara y se desplaza poco; biografía en grupos; cifras que suben una vez con el ancho reservado. El valor final está siempre en el DOM para lectores de pantalla.
- **FAQ:** apertura breve con CSS (`::details-content` donde existe; en el resto, como hoy).
- **Cierre** (`ClosingScene`): un punto que se abre en anillos, retícula, nodos y una interfaz. El botón a la formación tiene magnetismo leve solo con puntero fino: se mueve el texto, no el área de clic. El pie sigue la superficie oscura, sin salto de fondo. **Sin brillo nuevo:** sería otra excepción de marca.

**Cambios en componentes existentes (sin efecto en el sitio):** `Stats` acepta `count` y `InstructorSection` acepta `fade` y `countStats`, los dos apagados por defecto. `AgentRobots` exporta `Robot` y `ROBOTS`.

## Reglas que se mantienen
- **Reposo visible:** sin JavaScript o con «reducir movimiento» se ve el estado final de cada escena, sin alturas extra ni controles que no harían nada.
- **Sin scroll secuestrado:** la página baja a su velocidad; las escenas fijas son `sticky`.
- **Marca:** solo los tokens de `tokens.css`. La paleta del PDF es aproximada y no se agrega. Las excepciones de ADR-0020 (brillo y robotitos) siguen valiendo solo para esas piezas.
- **Contenido:** textos aprobados (`HOME_RESULTS`, `COURSE_INCLUDES`, `INSTRUCTOR`, `HOME_FAQ`). Las demos se presentan como ejemplos; no hay fechas, testimonios ni resultados inventados.

## Verificación (etapa 1)
- `tests/e2e/lab/motion-v2.spec.ts`: 11 pruebas, que pasan en Chromium, Firefox y WebKit (33 de 33).
- Línea de base de rendimiento de la portada actual: [evidence/dev-22/linea-de-base-perf.md](../progress/evidence/dev-22/linea-de-base-perf.md). El rendimiento de las escenas se mide en la etapa 2, sobre el build de producción.
- Detalle y `npm run check` en el [informe](../progress/S05_DEV22_resultados_motion_v2.md).

## Pendiente
- ~~OK del propietario al prototipo.~~ Dado el 2026-12-17 (ver «Etapa 2»). Con su OK empieza la etapa 2: pasar cada escena a la portada, decidir si `HomeScroll` migra a la primitiva de GSAP (un solo sistema de scroll), medir contra la línea de base y actualizar `tests/e2e/prod/movimiento.spec.ts`.
- Preguntarle si quiere el brillo de cobre también en el cierre (otra excepción de marca).

## Consecuencias
- Una dependencia más: unos 45 KiB comprimidos (gzip) de GSAP + ScrollTrigger (28 + 18 KiB), solo en las páginas que lo usen. Desde la etapa 2, la portada.
- La portada va a ser más larga de recorrer: las escenas fijas suman unas siete pantallas en escritorio.

## Etapa 2: la portada (2026-12-17)
El propietario recorrió el prototipo y pidió «por ahora dejemosla asi, pasala a produccion». Producción sigue cerrada (Access y mantenimiento, gate A4): eligió verla en **staging**.

- `src/app/page.tsx` usa las escenas tal como estaban en el prototipo, sin cambios de diseño. Se retiran el laboratorio `/laboratorio/motion-v2`, `MethodSteps` y `DrawIllustration`, que ya no usa ninguna página.
- `HomeScroll` sigue a cargo del brillo, la frase fija y los títulos letra por letra. No migra a GSAP: funciona y no había pedido.
- Las pruebas del prototipo pasan a `tests/e2e/prod/movimiento.spec.ts`, sobre el build de producción. La de los robotitos se mide en el curso, donde sigue la tarjeta animada.
- Rendimiento, inicio móvil: 95 (95–98) contra 98 (95–99) de la línea de base; LCP 932 ms contra 927 ms; CLS 0; TBT 235 ms contra 164 ms; JS 206,6 KiB contra 158,7 KiB. Escritorio: 100, igual. Ver [perf-portada-v2.md](../progress/evidence/dev-22/perf-portada-v2.md).
- Quedan abiertos, sin urgencia: la intensidad del despiece, el largo de la página y el brillo en el cierre.
