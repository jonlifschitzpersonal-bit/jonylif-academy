# ADR-0019 — Movimiento en el sitio: principios y prototipo

- **Fecha:** 2026-12-16 · **Estado:** propuesta (prototipo en el laboratorio, esperando revisión del propietario) · **Ticket:** DEV-19, pedido del propietario fuera del backlog del handoff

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

## Estado y verificación
- **Prototipo:** `/laboratorio/movimiento`, solo en `next dev`. No entra al build: se verificó que `.next/static` no lo contiene y `check:artifacts` pasa.
- **Pruebas:** `tests/e2e/lab/movimiento.spec.ts`, 11 en Chromium y 22 en Firefox y WebKit, todas PASS.
  - sin overflow en los 6 anchos;
  - axe A/AA con la animación terminada;
  - «reducir movimiento»: todo visible, ninguna animación corriendo y sin controles;
  - pausa, reanudar y repetir;
  - el dibujo al aparecer.

## Pendiente
- Aprobación del propietario sobre el prototipo y sobre qué piezas pasan al sitio.
- Al implementar: tokens de movimiento en `tokens.css`, reglas en `components.css`, la integración del cambio de página con Next y una medición de LCP y CLS de la portada contra el presupuesto de ADR-0016. La entrada del H1 se ajusta si afecta el LCP.
