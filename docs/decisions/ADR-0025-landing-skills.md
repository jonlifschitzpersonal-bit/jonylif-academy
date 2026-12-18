# ADR-0025: repensar la landing con Taste Skill y UI UX Pro Max (DEV-23)

**Fecha:** 2026-12-17. **Estado:** aprobada por el propietario como versión final el 2026-12-17 (dirección A, PR #52). **Reemplaza:** ADR-0024 (Motion Design V2), que el propietario no aprobó.

> **Reemplazada en parte por [ADR-0027](ADR-0027-design-system-v2.md)** (2026-12-18): secciones de pantalla entera y antetítulos numerados.

## Contexto
El propietario recorrió Motion Design V2 en la portada (PR #51, cerrado sin mergear) y dijo: «no me gusta nada, ni las ilustraciones ni nada». Lo único que le gusta es el hero y la frase fija que sigue. Pidió repensar toda la landing que viene después. Pidió además investigar dos skills de diseño, Taste Skill y UI UX Pro Max, y no hacer ilustraciones por ahora.

## Decisiones del propietario (2026-12-17)
- **Skills:** solo Taste Skill y UI UX Pro Max, ninguna otra.
- **Alcance:** cambian la estructura y el diseño. Los textos aprobados son la materia prima y no se inventa nada.
- **Visuales:** interfaz real y tipografía, sin ilustraciones.
- **Proceso:** 2–3 direcciones completas en el laboratorio. Él elige y recién entonces se toca la portada.

## Las skills
Se instalaron a nivel de usuario (`~/.claude/skills`), **fuera del repo**, con `npx skills add … -g -a claude-code --copy`. Antes se leyó su código: no mandan datos afuera, salvo a la página que revisan, y escriben solo en su carpeta de salida. Las dos son MIT.

| Skill | Origen y versión | Qué se toma | Qué se descarta y por qué |
|---|---|---|---|
| Taste Skill (`design-taste-frontend`) | github.com/Leonxlnx/taste-skill, 2.5.1 (commit `952435f`) | Clasificación `software`. Reglas de pantalla: una sección por pantalla con el h2 arriba, bordes iguales, separación por cambio de fondo, columnas de un split alineadas arriba y el texto a la izquierda. Nada aparece con el scroll. Una escala de títulos y un estilo de botón. Sin pie bajo las imágenes. La interfaz real en ventanas. Su revisor `consistency.mjs` en 1440 y 390 | Sus paletas, fuentes y fotos de stock (la marca está fija y no se inventa material); su kit de `assets/` en `public/`; los efectos y shaders (sin glows nuevos); su gate como hook de Stop (se corre a mano) |
| UI UX Pro Max (`ui-ux-pro-max`) | github.com/nextlevelbuilder/ui-ux-pro-max-skill (commit `b8120d2`) | El estilo «Minimalism & Swiss», con diales de variación 3, movimiento 3 y densidad 3. Tres patrones de landing, uno por dirección: «Minimal Single Column», «Product Demo + Features» y «Scroll-Triggered Storytelling», este último sin efectos de scroll | Su paleta (turquesa y naranja) y su tipografía (Baloo 2 y Comic Neue, pensadas para chicos); el patrón con testimonios, porque no hay testimonios reales; su snippet de GSAP con fade al entrar |

## Qué se hizo
`/laboratorio/landing?d=a|b|c` existe solo en `next dev`. Tiene el hero, el brillo y la frase fija reales, y después una de tres direcciones:
- **A · Índice editorial:** todo tipográfico. Números grandes 4 · 11 · 55, el programa como índice de niveles y módulos, la metodología en cuatro columnas y los resultados en filas.
- **B · Producto en pantalla:**
  - el programa como el archivo `programa.md`;
  - resultados con un diff, una sesión de agentes y el registro de una automatización;
  - la metodología con una corrida de `npm test`.

  Todo va marcado «Ejemplo» en la barra de la ventana.
- **C · Recorrido:** el programa como una línea de avance de cero a experto, de dos pantallas. La metodología en una fila, resultados con terminales chicas, e instructor y preguntas lado a lado.

Código en `src/components/landing-lab/`, estilos en `src/styles/landing-lab.css` (solo tokens) y prueba en `tests/e2e/lab/landing.spec.ts`.

## Verificación
- Revisor de Taste en 1440 y 390. Se cuentan solo los FAIL de las secciones nuevas, sin el hero, la frase fija ni el encabezado, que no cambian:

  | Página | FAIL |
  |---|---|
  | Portada de `main` (línea de base) | 53 |
  | Dirección A | 43 |
  | Dirección B | 39 |
  | Dirección C | 36 |

  Desaparecen los 15 «scroll-reveal» de la portada actual. Lo que queda es sobre todo diferencia de sistema: Taste mide el contenedor con sus márgenes (96 px), el sitio usa 144 px. Quedan también decisiones editoriales, como títulos aprobados que no nombran un objeto. Detalle en el informe.
- `tests/e2e/lab/landing.spec.ts`: 12 de 12 en Chromium. En las tres direcciones:
  - axe en 390 y 1440;
  - sin desborde;
  - «reducir movimiento» y sin JavaScript;
  - anclas y enlaces reales.
- Build y `check:artifacts`: PASS. El laboratorio no entra al build.

## Pendiente
- Que el propietario elija una dirección, o una mezcla.
- Después: pasarla a la portada; retirar Motion V2 (laboratorio `motion-v2`, escenas, `motion-v2.css` y GSAP si queda sin uso); actualizar las pruebas de producción; medir con `perf:lab`; `npm run check`.

## Etapa 2: la dirección A en la portada (2026-12-17)
**Decisiones del propietario:**
- «Vamos con la A, la primera».
- «Agentes» se repetía demasiado en el plan del curso. Se renombraron:
  - los cuatro niveles: «Primeros pasos con Claude Code», «Trabajo en equipo y mejores resultados», «Resultados confiables y medibles», «Aplicaciones, automatización y proyecto final»;
  - M04 «Coordina varios agentes» (pidió que ahí sí diga «agentes»);
  - M06 «Haz que el trabajo se corrija solo»;
  - M07 «Haz tu sistema más confiable»;
  - M08 «Mide y mejora los resultados».

  En el programa, «agentes» queda solo en M03 y M04. Los textos fuera del programa no cambian: el subtítulo del curso y la fila «Agentes» de resultados.
- **Fuente de verdad de los títulos:**
  - el sitio usa los nuevos (`src/content/academy.ts`);
  - el «Temario visible» del programa académico y el roadmap R00 viven en el paquete de referencia y no se editan desde este repo. Hay que actualizarlos aparte;
  - mientras tanto, `tests/unit/academy.test.ts` lista los cuatro renombres como excepciones explícitas y falla cuando el programa cambie, para borrarlas.

**Qué cambia en el código:**
- `src/app/page.tsx`: hero, brillo y frase fija como estaban, y después `HomeSections` (`src/components/home/`). Estilos en `src/styles/home.css`.
- Orden nuevo de la portada: formación, programa, metodología, resultados, instructor, FAQ y cierre. «Conoce el programa» pasa a ser «Ver programa», con el mismo destino.
- **Se retira:**
  - el laboratorio de direcciones y el de Motion V2, con sus escenas, `motion-v2.css` y GSAP (desinstalado);
  - `DrawIllustration` (ilustraciones que se dibujan) y `MethodSteps` (pasos que avanzan con el scroll), de ADR-0019 y ADR-0020;
  - las entradas `data-fade` y el zoom de HomeScroll, y el contador de cifras de `Stats`.
- **Queda:** HomeScroll con el brillo y la frase fija; los robotitos (ADR-0020) siguen en la página del curso.

**Verificación:**
- `perf:lab` contra la línea de base de DEV-22, en la portada:

  | Medida | DEV-22 | Ahora |
  |---|---|---|
  | Puntaje de rendimiento en móvil | 98 | 100 |
  | LCP en móvil | 927 ms | 779 ms |
  | TBT en móvil | 164 ms | 43 ms |
  | JS | 158,7 KiB | 153,2 KiB |

  Detalle en `docs/progress/evidence/dev-23/perf.md`.
- Revisor de Taste en 1440, 1024, 820, 768 y 390. Se corrigió la foto estirada en tableta. Quedan, por decisión:
  - los números grandes 4 · 11 · 55, más grandes que el h1, que son el momento tipográfico de A;
  - «no-visual», porque el propietario pidió no hacer ilustraciones;
  - las franjas de fondo propio y los bordes, porque el sitio mide 144 px y Taste, 96.

## Modo de iteración rápida (2026-12-17)
**Decisión del propietario:** «que sea todo más rápido». Hasta que diga que la landing es la versión final, cada pedido sobre la landing solo se edita y se ve en `localhost`. No se corren pruebas, revisores ni mediciones, no se escriben documentos y no se hace commit ni PR por cambio. Es una excepción temporal a «commit y push en cada cambio» y vale solo para la landing. Con la versión final se hace todo una vez: `npm run check`, `perf:lab`, informe y PR, en la rama `feat/DEV-23-landing-ajustes`.

## Versión final (2026-12-17)
**Decisión del propietario:** «ya está lista». La landing del PR #52 queda como versión final y se cierra el modo de iteración rápida. En ese modo no se cambió código: la portada es la misma que pasó el `npm run check` completo y el CI `verify` del PR #52, así que esas corridas valen como comprobación final. Desde acá, los cambios a la landing vuelven al flujo normal por ticket.
