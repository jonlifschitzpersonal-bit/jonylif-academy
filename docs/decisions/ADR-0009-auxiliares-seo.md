# ADR-0009 — Ayuda, legales, 404, metadata, robots y sitemap (DEV-07)

- **Fecha:** 2026-12-15 · **Aprobador:** pendiente de revisión del propietario · **Estado:** implementada

## Decisiones
1. **Ayuda (`/ayuda`).** Solo preguntas que aplican hoy: disponibilidad, que la lista de espera no es una compra, y estado de los recursos (el texto cambia solo cuando haya recursos publicados). Las preguntas de recuperación de enlaces llegan con DEV-10. No hay contacto: `HELP_CONTACT` está vacío hasta tener una dirección aprobada, y la página lo dice («Todavía no hay un canal de contacto publicado.»). Se habilita «Ayuda» en el footer.
2. **Legales (`/privacidad`, `/terminos`).** Hay una plantilla `LegalView` y los textos viven en `src/content/legal.ts`. Sin texto aprobado (gate Legal), la página responde 404 y el enlace del footer sigue oculto; un test vincula las dos cosas. No se publica la maqueta del prototipo. El esqueleto se revisa en `/laboratorio/legal`, solo en `next dev`.
3. **404.** Responde con estado HTTP real, también para slugs de borradores. Ofrece «Volver al inicio» y «Conocer la formación»; «Explorar recursos» aparece solo si hay recursos publicados.
4. **Interruptor de indexación `INDEXING_ENABLED` (apagado).** Si se activa sin `APP_ENV=production` y sin un `APP_ORIGIN` https con dominio real, el servidor y el build fallan. Comportamiento según el estado:

   | Estado | Cabecera y meta | robots.txt | sitemap.xml | Canonical |
   |---|---|---|---|---|
   | Apagado (hoy) | `X-Robots-Tag` y meta robots en noindex | `Disallow: /`, sin línea `Sitemap` | vacío | ninguno, no se inventa una URL |
   | Encendido | sin noindex | `Allow: /` y `Sitemap` | URLs absolutas de `indexableRoutes` | por página, contra `metadataBase` |

   `indexableRoutes` incluye inicio, curso y ayuda, más biblioteca, roadmap y fichas publicadas, y las legales aprobadas. Excluye flujos, filtros, laboratorio y borradores.

   El modo encendido se verificó una vez con un dominio ficticio (`https://academia.example`), sin desplegar. Activarlo de verdad requiere aprobar el lanzamiento y el dominio.
5. **Metadata.** Cada página tiene título y descripción propios, con `lang="es"`. No hay Open Graph, tarjetas sociales ni datos estructurados (Course/Offer) hasta tener activos y oferta aprobados.
6. **Sin terceros.** No hay trackers, píxeles ni scripts externos; DEV-13 define la analítica.
