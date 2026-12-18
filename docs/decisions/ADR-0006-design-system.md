# ADR-0006 — Design system, fuentes y laboratorio local (DEV-04)

- **Fecha:** 2026-12-14 · **Aprobador:** pendiente de revisión del propietario (gate Visual) · **Estado:** implementada

> **Reemplazada en parte por [ADR-0027](ADR-0027-design-system-v2.md)** (2026-12-18): paleta, fuentes, radios y superficies oscuras.

## Decisiones
1. **Tokens.** `src/styles/tokens.css` es la fuente de verdad: los tokens S01 P07 más la capa S04 P03 de `assets/ui.css` (radios de 4px, contenedor de 1248px, gutters 48/32/20/16, colores funcionales Paper, Error, Success y Disabled). Cuando S01 y S04 difieren, como en los radios (S01: 6px y 8px; S04: 4px), manda S04, que es posterior y coincide con `component-contracts.md`. Tailwind 4 mapea los tokens con `@theme inline` (`bg-ivory`, `text-copper-ink`, `font-serif`…). El CSS propio vive en `@layer base` y `@layer components` para que las utilidades puedan sobrescribirlo.
2. **Fuentes.** Instrument Serif (400 normal e itálica), Inter y JetBrains Mono, todas con licencia SIL OFL 1.1, cargadas con `next/font/google`. Se descargan en el **build** y se sirven desde el propio dominio, así que el visitante no hace pedidos a Google (el E2E lo verifica). Efecto: el build necesita red hacia Google Fonts. Procedencia: Google Fonts, el mismo origen que referencian S01 P06 y P07.
3. **Desviación visual del prototipo.** El prototipo usaba `letter-spacing: -0.04em` e interlineado 1.02, calibrados para la fuente de reemplazo de sus capturas: S04 aclara que «en capturas se usan fallbacks», y P07 que «P06 no pudo validar localmente el render exacto de Instrument Serif». Con la fuente real, ese tracking pegaba las palabras. Se pasó a **-0.01em** y a los interlineados de marca de S01 P06/P07 (1.05 en display/H1 y 1.1 en H2). Requiere confirmación visual del propietario.
4. **Navegación con destino operativo.** `src/content/site-nav.ts` registra cada ítem con el ticket o gate que lo habilita. Hoy no hay ninguno activo, así que el header muestra solo el logo y el footer solo la marca. Se activan en DEV-05 a DEV-07 o cuando su gate lo permita.
5. **Laboratorio de componentes solo local.** Vive en `src/app/laboratorio/page.dev.tsx`. `next.config.ts` agrega la extensión `dev.tsx` únicamente en la fase `PHASE_DEVELOPMENT_SERVER`, así que `next build` no la incluye. Controles: el smoke exige 404 en `/laboratorio` y `check:artifacts` busca el marcador `LAB-LOCAL-NO-PUBLICAR-4C1D`. El escáner ignora `.next/dev` (salida de `next dev`) solo en el primer nivel.
6. **Componentes incrementales.** Se implementaron los que usan DEV-04 y DEV-05: Header (con menú mobile), Footer, Hero, Button/ButtonLink, TextLink, Section/Eyebrow/Note, Stats, Accordion y Breadcrumbs, además de NotFound. ResourceCard, ResourceDetail, SearchFilters, Field, Checkbox, FormStatus, FlowSteps y VerificationPanel se hacen en DEV-06, donde se usan («no obligar a crear archivos sin uso», P02 §4.3).
7. **Dependencias nuevas de desarrollo:** `@playwright/test` 1.66.0 (ya prevista en ADR-0001) y `@axe-core/playwright` 4.14.1, para la revisión automática de accesibilidad y contraste que piden UI-03 y P02 §9. 0 vulnerabilidades.

8. **Sin archivos de agentes generados por Next.** `next dev` de Next 16.5 escribe un `AGENTS.md` con instrucciones para agentes de código. Va contra la regla del proyecto («no crear ni activar configuraciones de agentes»), así que se desactivó con `agentRules: false` y `experimental.agentUpgrade/agentFeedback: false` en `next.config.ts`, y se borró el archivo. Verificado: no se regenera tras `next build` ni tras `next dev` (E2E).

## Diferencias de implementación respecto del HTML del prototipo
- Las flechas ↗ de los CTA son un `<span aria-hidden>` en lugar de contenido CSS `::after`, para que los lectores de pantalla no lo anuncien.
- En Stats, la etiqueta va antes que el valor en el DOM (`dt`/`dd` válidos) y el CSS invierte el orden visual.
- En el acordeón, el título es un heading dentro de `summary`, para poder navegar por encabezados.
- El texto del hero usa la clase `.hero-lead` en vez de `.hero p`. Con `.hero p`, el eyebrow (un `<p>`) heredaba 20px; hay un test de regresión.
- No se implementan la barra de revisión interna ni el router por hash del prototipo.
