# ADR-0019 — Movimiento en el sitio: principios y prototipo

- **Fecha:** 2026-12-16 · **Estado:** aprobada por el propietario («pasalo todo al sitio real», 2026-12-16), implementada · **Ticket:** DEV-19, pedido del propietario fuera del backlog del handoff
- **Reemplazada en parte por:** [ADR-0020](ADR-0020-scroll-portada.md) (2026-12-16), en las reglas «Sin animaciones por scroll» y «Dentro de la marca», y en el ciclo automático de la metodología.

## Contexto
El propietario ve el sitio «muy simple, muy estático» y pidió más dinamismo: efectos y animaciones. El handoff no define movimiento; solo exige respetar «reducir movimiento». Hoy el sitio tiene una sola transición, la de color de los botones.

Se evaluó la skill externa Taste Skill y se descartó. Arma la página desde su propia plantilla, paleta, tipografía y fotos, y su catálogo de efectos incluye auroras, gradientes, brillos y WebGL, que la marca prohíbe. Además corre código de terceros. Sus reglas de movimiento sí se toman como referencia.

## Propuesta
Seis piezas, sin librerías nuevas: CSS y un poco de JavaScript propio.
1. **Terminal en la portada:** una sesión ilustrativa de Claude Code. Se escribe el pedido, aparecen el plan y la edición, y las pruebas pasan. Corre una vez (unos 9 s), con pausa, reanudar y repetir, y un texto equivalente para lectores de pantalla.
2. **Entrada del encabezado:** una sola vez al cargar, con un escalonado corto.
3. **Metodología:** los cuatro pasos se iluminan en ciclo. Son tres vueltas, con pausa; el ciclo se detiene con el mouse encima o con el foco adentro. Los textos son los ya aprobados (`COURSE_INCLUDES`).
4. **Ilustraciones:** los trazos se dibujan una vez al entrar en pantalla. Si la ilustración ya estaba visible al cargar, no se anima.
5. **Respuesta al mouse y al foco:**
   - la flecha del botón se desplaza y el botón se hunde al presionarlo;
   - el subrayado del enlace se ajusta;
   - el anillo de foco se acerca al aparecer;
   - en las tarjetas, la línea superior se completa en cobre y la ilustración se acerca un 3 %.
6. **Cambio de página:** un fundido corto con View Transitions. En el laboratorio se simula dentro de un marco; la integración con la navegación de Next se decide al implementarlo.

## Reglas
- **Reposo visible:** el estado en reposo del CSS es el final. Las animaciones parten de oculto con `both`, así que sin JavaScript o con «reducir movimiento» todo queda quieto y visible (`base.css` ya anula animaciones y transiciones).
- **Pausa:** lo que se mueve más de 5 s tiene pausa (WCAG 2.2.2). Con «reducir movimiento» no se muestran los controles, porque nada se mueve.
- **Sin animaciones por scroll:** nada se anima por hacer scroll, salvo el dibujo único de las ilustraciones. No hay fundidos por sección, parallax, scroll secuestrado ni contadores.
- **Dentro de la marca:** sin brillos, gradientes ni efectos de fondo; solo los tokens de color existentes.

## Implementación (2026-12-16)
El propietario revisó el prototipo y aprobó pasar las seis piezas al sitio. El prototipo del laboratorio se retiró: lo reemplazan los componentes reales.

**Componentes**
- `src/components/motion/TerminalSession.tsx`: la terminal.
- `src/components/motion/MethodSteps.tsx`: la metodología en ciclo.
- `src/components/art/DrawIllustration.tsx`: las ilustraciones que se dibujan.
- `src/components/motion/useReducedMotion.ts`: la preferencia de «reducir movimiento».

**Hero**
- Todos los heroes del sitio tienen la entrada escalonada.
- La portada usa el nuevo `media` para la terminal, en lugar de la ilustración «construccion».

**Portada**
- «Primera formación» y «Metodología» usan `DrawIllustration`.
- La metodología conserva su texto y suma los cuatro pasos. «Proyecto integrador previsto» pasó a ser el paso 4.

**Cambio de página:** `src/app/template.tsx` envuelve cada página en `<ViewTransition>` de React 19.3, que Next 16 activa al navegar con `<Link>` sin configuración. Es un fundido de salida de 160 ms y uno de entrada de 340 ms con subida de 10 px. Con «reducir movimiento», `base.css` anula también los pseudoelementos `::view-transition-*`.

**Estilos**
- Tokens de movimiento en `tokens.css`: `--ease-out`, `--ease-in-out`, `--dur-fast`, `--dur-base` y `--dur-enter`.
- Reglas en `components.css`, sección «Movimiento».

**Correcciones que encontraron las pruebas existentes al pasarlo al sitio**
- **Choque de clases:** la clase `steps-list` ya existía en las fichas de recursos. Los pasos usan ahora `method-*`.
- **Contraste del foco:** el anillo de foco del botón de pausa tenía 2,63:1 sobre la terminal oscura. La terminal usa `.dark`, así que el foco es cobre claro.
- **Recorte con zoom:** con zoom al 200 % y con letra al 200 %, el texto que se escribe quedaba recortado. Ahora se descubre con `clip-path` y no con ancho y `overflow`, así que en reposo no hay nada recortado.
- **Texto de la sesión:** la terminal ya no usa un texto oculto aparte. La sesión está entera en el DOM desde el principio, porque la animación es solo visual, y los lectores de pantalla la leen tal cual. Los símbolos decorativos van ocultos.

**Cambio en el helper de pruebas:** `expectNoAxeViolations` ahora lleva las animaciones finitas a su final (`finish()`) en lugar de esperarlas. El estado medido es el mismo, el final, y el ciclo de la metodología dura unos 35 s. Las infinitas siguen igual.

## Estado y verificación
- **Prototipo (retirado):** estuvo en `/laboratorio/movimiento`, con 11 pruebas en Chromium y 22 en Firefox y WebKit.
- **Sitio:** `tests/e2e/prod/movimiento.spec.ts`, sobre el build de producción.
  - «reducir movimiento»: todo visible, ninguna animación corriendo y sin controles;
  - sin JavaScript, la sesión se ve completa;
  - pausa, reanudar y repetir de la terminal, y pausa de la metodología;
  - el dibujo al aparecer.
- Las pruebas existentes de accesibilidad de la portada siguen pasando: axe en reposo y en hover, zoom, foco con Tab y la 2.3.3 con movimiento reducido.

## Pendiente
- Que el propietario lo vea en staging. Hace falta una release nueva, con su aprobación para actualizar staging.
