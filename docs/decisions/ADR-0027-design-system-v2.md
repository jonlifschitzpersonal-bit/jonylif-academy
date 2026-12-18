# ADR-0027 — Design system nuevo: blanco, negro y un trío de color (DEV-24)

- **Fecha:** 2026-12-18 · **Estado:** pedida por el propietario e implementada en la rama; portada vista por él en local («el resto está perfecto»); resto del sitio pendiente de su revisión · **Ticket:** DEV-24, fuera del backlog del handoff
- **Reemplaza en parte a:** [ADR-0006](ADR-0006-design-system.md) (paleta, fuentes, radios y superficies oscuras), [ADR-0019](ADR-0019-movimiento.md) (terminal animada del hero), [ADR-0020](ADR-0020-scroll-portada.md) (colores del brillo y robotitos) y [ADR-0025](ADR-0025-landing-skills.md) (secciones de pantalla entera y antetítulos numerados). Lo demás de esos ADR sigue vigente.

## Contexto
El propietario pidió cambiar todo el diseño de la academia por el de un documento que aportó, un análisis de terceros del sitio de otra marca. Después aportó un paquete con los gráficos y pidió cambiar solo eso de la portada.

## Decisiones del propietario (2026-12-18)
1. **Sistema:** fondo blanco, tarjetas con borde fino, botones negros redondeados y un trío cian, amarillo y coral solo en detalles.
2. **Letra:** Lexend (500) en los títulos, para no usar la misma del documento. Inter en los textos y JetBrains Mono en el código.
3. **Secciones:** se rearman con las piezas nuevas, con los mismos textos y el mismo orden.
4. **Brillo y frase fija:** se mantienen, con los colores nuevos. Es una excepción a «no llenar superficies grandes de color».
5. **Logo:** la misma forma, con el punto en coral `#f34a60` y el nombre en `#151515`.
6. **Gráficos:** ventanas oscuras de terminal, del paquete que aportó. Reemplazan a la terminal animada del hero, a las ilustraciones y a los robotitos.

## Criterios
- **Se toma el sistema, no la marca analizada:** nada de su nombre, logo, textos, fotos ni franjas. Tampoco piezas sin contenido real (testimonios, logos de clientes, precios).
- **Sin secciones oscuras.** La ventana oscura es un objeto sobre fondo claro. Se eliminaron `.dark`, `tone="dark"` y el botón para fondo oscuro.
- **El trío nunca va como texto:** no llega al contraste mínimo. Para texto existen `--cyan-deep`, `--amber-deep` y `--coral-deep`. Error = coral oscuro, éxito = cian oscuro, foco = negro.
- **Gráficos** (`src/components/art/`): seis escenas hechas con barras y líneas, sin texto dentro del dibujo, sin imitar un producto real y sin los tres puntos de macOS. Un color por ventana: cian para aplicaciones, amarillo para agentes y coral para automatizaciones. Tres juntas van siempre en ese orden. Las secuencias van en cascada; en celular, una debajo de la otra.
- **Accesibilidad:** la ventana lleva una descripción, o se oculta a los lectores de pantalla cuando el texto de al lado ya dice lo mismo.

## Documento de referencia y licencia
El documento es de getdesign.md. Su [licencia](https://getdesign.md/license), leída el 2026-12-18, permite crear un diseño propio a partir del archivo, también comercial. No permite publicarlo en un repositorio público, ni imitar la marca al punto de confundir. **El documento no está en este repo y no se sube.**

## Pruebas que cambian porque cambió lo pedido
| Prueba | Antes | Ahora |
|---|---|---|
| `prod/layout.spec.ts`, fuentes | Instrument Serif | Lexend |
| `prod/pages.spec.ts`, antetítulos | Numerados del 02 al 08 | Siete, sin números |
| `prod/pages.spec.ts`, secciones | Cada una ocupa pantallas enteras | Al menos 128 px de aire entre secciones; el título sigue arriba (menos de 200 px; en el cierre, 240, porque va dentro de un panel) |
| `prod/movimiento.spec.ts`, terminal | Pausar, reanudar y repetir | Cascada quieta, en orden, con descripción y sin taparse en celular. Sin animación ya no hace falta la pausa |
| `prod/movimiento.spec.ts`, robotitos | La escena animada | Ventanas del curso decorativas y quietas |
| `unit/academy.test.ts`, ilustraciones | SVG sin scripts, enlaces ni fechas | Lo mismo, y además sin texto ni colores sueltos, con el orden del trío |
| `lab/components.spec.ts`, antetítulo | 11 px | 14 px |

Las de contraste, teclado, movimiento reducido, 320 px, textos y enlaces no se tocaron.
