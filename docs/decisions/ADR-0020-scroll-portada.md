# ADR-0020 — Portada animada con el scroll, brillo de cobre y robotitos de agentes

- **Fecha:** 2026-12-16 · **Estado:** aprobada por el propietario, implementada (PR #19, `326a8aa`) y en staging desde 2026-12-16 · **Ticket:** DEV-20, pedido del propietario fuera del backlog del handoff
- **Reemplaza en parte a:** [ADR-0019](ADR-0019-movimiento.md), en las reglas «Sin animaciones por scroll» y «Dentro de la marca». El resto de ADR-0019 sigue vigente.
- **Reemplazada en parte por:** [ADR-0024](ADR-0024-motion-v2.md) (2026-12-17), en «Sin librerías nuevas» (se suma GSAP). Las excepciones de marca del brillo y de los robotitos siguen vigentes y valen también para los robotitos de la demo de agentes.

> **Reemplazada en parte por [ADR-0027](ADR-0027-design-system-v2.md)** (2026-12-18): colores del brillo y robotitos.

## Contexto
Con el movimiento de DEV-19 ya en staging, el propietario pidió ir más lejos: «todo animado, scroll con animaciones», y que «cuando hablamos de agentes aparezcan como robotitos animados». Como referencia de estilo pegó la descripción de una landing de otra marca: un brillo en forma de cuenco que se hunde con el scroll y una frase fija que se revela letra por letra.

Esa página no se copia: ni su texto, ni su marca, ni su estructura. Se toma solo la idea del brillo que acompaña al scroll y del texto que se revela, con los textos, colores y tipografías de jonylif.

## Decisiones del propietario (2026-12-16)
Se le preguntó, con opciones, y eligió:
1. **Agentes: «Robotitos animados».** Es una excepción explícita a la regla de marca «sin robots» del CLAUDE.md y del handoff. Vale solo para la ilustración de agentes.
2. **Fondo: «Brillo degradado en cobre».** Es una excepción explícita a «sin gradientes IA ni glows». Vale solo para el brillo de la portada, hecho con los colores de la marca: marfil hacia cobre, sin violetas ni neones.
3. **Proceso: «Directo al sitio»,** sin pasar antes por el laboratorio.

El resto de las reglas de marca sigue igual: Ivory, Copper Ink, Charcoal, Instrument Serif e Inter; sin testimonios inventados ni urgencia ficticia.

## Qué se hizo
**Escena de scroll de la portada** (`src/components/motion/HomeScroll.tsx`)
- **Brillo de cobre:** un canvas de 96×60 estirado a toda la ventana, detrás del contenido. Al cargar cae desde arriba y florece (1,3 s). Al bajar se hunde y se abre hasta cubrir la pantalla. Cuando llega a su lugar se detiene: no tiene movimiento propio ni gasta CPU en reposo. Los colores salen de dos tokens nuevos, `--glow-core` y `--glow-rim`, en `tokens.css`.
- **Frase fija:** el texto aprobado de la metodología («Aprende mediante ejemplos progresivos. Comprueba qué funciona y corrige los problemas antes de continuar.») queda fijo en pantalla mientras se revela letra por letra con el scroll: de marfil a cobre y a carbón. Se movió desde la sección de metodología, donde estaba como párrafo, para no repetirlo.
- **Panel de la formación:** sube sobre el brillo. Su título se revela con el scroll, el texto aparece al entrar y la ilustración crece hasta su tamaño.
- **Títulos:** el del hero se escribe letra por letra al cargar (CSS). Los de formación, resultados, metodología y próximo paso, con el scroll.
- **Metodología:** los cuatro pasos avanzan con el scroll, con una barra de cobre que se completa. Reemplaza al ciclo automático de DEV-19: como lo mueve la persona, ya no hace falta reproducción automática ni botón de pausa.
- **Tarjetas de resultados:** aparecen una vez al entrar en pantalla, escalonadas.

**Robotitos** (`src/components/motion/AgentRobots.tsx`)
- Product, UX, UI y Critic, en SVG con los colores de la marca. Se pasan una ficha de cobre de uno a otro, parpadean y saltan al recibirla, y Critic la aprueba con un visto.
- La escena dura 4,6 s. Arranca al entrar en pantalla y se repite al pasar el mouse. Al durar menos de 5 s no necesita pausa (WCAG 2.2.2).
- Reemplaza a la ilustración «agentes» en las tarjetas de la portada y del curso.

## Reglas que se mantienen
- **Reposo visible:** sin JavaScript o con «reducir movimiento» todo se ve completo y quieto. El brillo queda fijo en su forma inicial, la frase es un bloque normal (no fija, sin tres pantallas de alto), no hay letras ocultas, las tarjetas no se esconden y los robots muestran la escena final.
- **Accesibilidad:**
  - Los textos partidos en letras van ocultos para lectores de pantalla. Los títulos llevan su texto en `aria-label` y la frase, en un `.sr-only`, porque `aria-label` en un párrafo no se lee de forma fiable. Las pruebas de recorte excluyen `.sr-only`, que se recorta a propósito.
  - Sobre el centro del brillo, el gris cálido da 3,2:1. Por eso, en la portada, el antetítulo y el texto del hero pasan al color de texto (8,5:1). El cobre de los títulos da 3,25:1 sobre el brillo y es texto grande (umbral 3:1).
  - Los robots son decorativos: la tarjeta dice lo mismo en texto.
- **Sin scroll secuestrado:** la página baja a la velocidad normal. La frase fija usa `position: sticky` sobre una sección alta, sin interceptar la rueda ni el teclado.
- **Sin librerías nuevas:** CSS y JavaScript propio.

## Verificación
- lint, typecheck y build: PASS.
- E2E: las pruebas de movimiento cubren:
  - «reducir movimiento» y sin JS;
  - nombres accesibles de los títulos;
  - frase oculta arriba, parcial a mitad y completa al final;
  - metodología por scroll;
  - tarjetas que aparecen;
  - robots: duración menor a 5 s, visto final y repetición al pasar el mouse.
- Rendimiento de laboratorio, inicio:
  - móvil: performance 99, LCP 920 ms, CLS 0, TBT 122 ms;
  - escritorio: performance 100, LCP 272 ms.

## Consecuencias
- La portada es más pesada de recorrer. El primer bloque de la página mide unas cuatro pantallas, por la frase fija.
- CLAUDE.md sigue diciendo «sin robots» y «sin gradientes IA ni glows». Esta ADR es la excepción vigente para estas dos piezas: si se suma otro robot u otro brillo, hace falta otra aprobación.
