# Resultado DEV-07 — Ayuda, legales, 404, metadata, robots y sitemap

**Fecha:** 2026-12-15 · **Rama:** `feat/DEV-07-auxiliares-seo` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `62fbfc8`, con DEV-06 mergeado y la taxonomía de temáticas del catálogo aprobada. No se agregaron dependencias.

## Qué se implementó
- **Páginas:**
  - `/ayuda`: tres preguntas vigentes, sin contacto inventado. «Ayuda» queda habilitada en el footer.
  - `/privacidad` y `/terminos`: plantilla `LegalView`, con 404 hasta tener texto aprobado. El esqueleto se ve en `/laboratorio/legal`, solo en `next dev`.
  - 404: alternativas publicadas (inicio, formación y, cuando haya, recursos).
- **Indexación:** interruptor `INDEXING_ENABLED`, apagado y validado con falla cerrada.
  - Funciones puras en `src/domain/seo.ts`: `indexableRoutes`, `sitemapUrls` y `robotsRules`.
  - Archivos `src/app/robots.ts` y `src/app/sitemap.ts`.
  - Canonical por página solo con indexación activa, y `X-Robots-Tag` condicionado.
- **Metadata:** descripción global y títulos y descripciones únicos por página.
- **Estilo:** footer con la marca y los enlaces alineados verticalmente (detalle de DEV-04).

## Comandos y resultados
| Comando | Exit | Resultado |
|---|---|---|
| `npm ci` (instalación limpia) | 0 | 0 vulnerabilidades |
| `npm run lint` / `typecheck` | 0 | sin errores |
| `npm test` (Vitest) | 0 | 93/93 |
| `npm run build` | 0 | nuevas rutas `/ayuda`, `/privacidad`, `/terminos`, `/robots.txt` y `/sitemap.xml`; no aparece el laboratorio |
| `npm run check:artifacts` | 0 | 403 archivos y 52 marcadores, sin hallazgos |
| `npm run smoke` | 0 | 200: `/`, `/curso/claude-code`, `/ayuda`, `/robots.txt`, `/sitemap.xml`. 404: `/privacidad`, `/terminos`, `/no-existe`, `/recursos`, `/recursos/roadmap`, un slug inexistente y `/laboratorio`. Todas con noindex |
| `npm run test:e2e` (Playwright, Chromium) | 0 | **107/107** antes del ajuste del footer; después del ajuste se volvió a correr el proyecto prod: 76/76 |

**Verificación del modo indexado** (una vez, local, sin desplegar):
- Build con `INDEXING_ENABLED=true` sin producción: **falla** con el mensaje de configuración.
- Build y `next start` con `APP_ENV=production` y `APP_ORIGIN=https://academia.example` (dominio ficticio):
  - `robots.txt` con `Allow: /` y la línea `Sitemap`.
  - Sitemap con 3 URLs absolutas.
  - Sin `X-Robots-Tag`, con meta `index, follow` y canonical absoluto.
- El servidor se detuvo y el build normal se regeneró y verificó con la regresión completa.

## Cobertura E2E nueva (`prod/seo.spec.ts`)
- **Metadata:** cada página publicada tiene `lang="es"`, título y descripción únicos y meta robots noindex. No hay canonical, Open Graph ni JSON-LD.
- **robots.txt:** `Disallow: /` y sin `Sitemap`. El sitemap no tiene ninguna `<url>`.
- **Ayuda:** 3 preguntas por teclado, sin `mailto`, formularios ni campos.
- **Legales:** `/privacidad` y `/terminos` dan 404 y no publican la maqueta.
- **404:** «Volver al inicio» y «Conocer la formación», sin recursos.
- **Footer:** «Ayuda» sí, legales no.
- `/ayuda` se sumó a los controles existentes: overflow en 6 anchos, axe, enlaces y texto prohibido.

## Defectos
Ninguno funcional. Se corrigió la alineación vertical del footer, un detalle visual de DEV-04.

## Fuera de alcance o no ejecutado
- **Gate Legal:** textos legales reales.
- **Gate Lanzamiento y DEV-15:** dominio y activación de la indexación.
- **Activos sociales:** Open Graph, cuando haya activos aprobados.
- **DEV-13:** analítica.
- **NOT RUN, DEV-14:** Lighthouse, lector de pantalla, zoom, Safari, Firefox y dispositivos físicos. No se afirma ninguna puntuación.

## Gates
- **Siguen pendientes:** Legal (privacidad y términos en 404), Lanzamiento (indexación apagada), Visual y Captación.

## Siguiente ticket
DEV-08: modelo de datos y migraciones. Requiere decidir cómo probar Postgres en local, porque en esta PC no hay Docker: Postgres embebido (PGlite o `embedded-postgres`) o instalar Docker Desktop.
