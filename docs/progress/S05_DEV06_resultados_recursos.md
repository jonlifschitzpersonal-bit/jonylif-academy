# Resultado DEV-06 — Biblioteca, fichas y roadmap

**Fecha:** 2026-12-15 · **Rama:** `feat/DEV-06-recursos` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `6e57b62`, con DEV-05 mergeado y aprobado. No se agregaron dependencias. La proyección pública sigue vacía: los 7 recursos del catálogo interno están en borrador.

## Qué se implementó
- **Lógica pura** (`src/domain/catalog/library.ts`):
  - búsqueda sin distinguir acentos ni mayúsculas, con filtros combinados por AND;
  - validación de parámetros de URL y temáticas derivadas de los datos;
  - enlaces (el roadmap tiene ruta propia), relacionados filtrados y tamaños de archivo.
- **Componentes** (`src/components/resources/`):
  - LibraryView, que separa «sin recursos» de «sin coincidencias»;
  - SearchFilters (formulario GET) con AutoSubmit (mejora progresiva);
  - ResourceCard (un único enlace, con el título para lectores de pantalla) y ResourceCover (16:9, con marcador si no hay portada);
  - ResourceDetailView y RoadmapView.
- **Páginas públicas:** `/recursos`, `/recursos/[slug]` (estática, `dynamicParams=false`) y `/recursos/roadmap`. Hoy las tres responden 404 (ADR-0008 §1).
- **Arnés local:** `/laboratorio/recursos`, con su ficha y su roadmap, sobre fixtures ficticios validados con el esquema público. Solo existe en `next dev`.
- **Descargas:** cerradas por código hasta DEV-17 (`DOWNLOADS_AVAILABLE = false`).

## Comandos y resultados
| Comando | Exit | Resultado |
|---|---|---|
| `npm ci` (instalación limpia) | 0 | 0 vulnerabilidades |
| `npm run lint` / `typecheck` | 0 | sin errores |
| `npm test` (Vitest) | 0 | 85/85 |
| `npm run build` | 0 | `/recursos` y `/recursos/roadmap` estáticas (404); `/recursos/[slug]` SSG sin parámetros; no aparece el laboratorio |
| `npm run check:artifacts` | 0 | 305 archivos y 52 marcadores (incluye títulos y slugs de los 7 borradores), sin hallazgos |
| `npm run smoke` | 0 | `/` y `/curso/claude-code` dan 200. Dan 404 `/no-existe`, `/recursos`, `/recursos/roadmap`, `/recursos/borrador-inexistente` y `/laboratorio`. Todas con noindex |
| `npm run test:e2e` (Playwright, Chromium) | 0 | **88/88** |

Al terminar quedaron libres los puertos 3100, 3110 y 3210, y no se generó `AGENTS.md`.

## Cobertura E2E nueva
- **Producción** (`prod/recursos.spec.ts`):
  - `/recursos` (también con filtros), `/recursos/roadmap` y cualquier slug dan 404 con noindex, sin formulario.
  - Con el catálogo privado disponible (local): las 7 rutas de borrador dan 404 y sus títulos no aparecen. En CI estos casos se omiten.
  - Ni el inicio ni el curso enlazan a `/recursos`.
- **Laboratorio** (`lab/recursos.spec.ts`):
  - **Biblioteca:**
    - lista, destacado, contador y un único enlace por tarjeta;
    - búsqueda «CONFIGURACION» → 1 de 5, con la URL `?q=…` y sin campos vacíos en la URL;
    - nivel «intermedio» → 3, porque incluye el recurso para todos los niveles;
    - nivel + temática → 0, con el mensaje de sin coincidencias;
    - «Limpiar filtros» restablece resultados **y** controles;
    - parámetros inválidos se ignoran;
    - «atrás» desde una ficha conserva los filtros;
    - estado «sin recursos» sin formulario;
    - búsqueda sin JavaScript.
  - **Ficha:**
    - meta, módulos de la formación, numeración visible;
    - relacionados: excluye el actual, el no publicado y los duplicados;
    - sin enlace de descarga por defecto; con `?descargas=1`, descarga directa;
    - sin relacionados no inventa ninguno;
    - slug desconocido → 404.
  - **Roadmap:** 4 niveles, panel de entrega informativo sin formulario, ancla `#mapa` y portada a todo el ancho.
  - **Las tres vistas:** 6 anchos sin overflow, y axe WCAG 2.1 A/AA a 390 y 1440 px.

## Revisión visual
Capturas en `docs/progress/evidence/dev-06/` (biblioteca, ficha y roadmap a 390 y 1440 px, con datos ficticios).
- **Igual al prototipo:** cabecera, destacado oscuro, filtros, tarjetas con portada 16:9 y estructura de la ficha.
- **Diferencias intencionales:**
  - Sin etiquetas «Borrador interno» ni notas de revisión.
  - El filtro tiene un botón «Buscar» (necesario sin JavaScript).
  - Sin portada aprobada, la tarjeta muestra el identificador como marcador.

## Defectos encontrados y corregidos
| ID | Severidad | Defecto | Corrección |
|---|---|---|---|
| D-01 | Media | **(DEV-05, ya en `main`)** El programa del curso no mostraba los números de módulo: el reset de Tailwind quita los marcadores de lista y el test solo revisaba el atributo `start` | `list-style: decimal` en `.curriculum ol` y `.steps-list`; los tests ahora verifican el estilo visible |
| D-02 | Media | «Limpiar filtros» restablecía la URL y los resultados, pero el select seguía mostrando el filtro anterior en la navegación del lado del cliente | El formulario se remonta con `key` cuando cambian los filtros; el test verifica los controles |
| D-03 | Media | La portada del roadmap colapsaba a un recuadro mínimo dentro del hero | `width: 100%` en `.resource-cover`; hay un test de tamaño |
| D-04 | Baja | **(DEV-04)** El 404 decía «No encontramos esta página» y el handoff dice «No encontramos esa página.» | Copy alineado con el handoff |
| T-01 | — | El test pedía «Ver recurso: título», pero Chrome agrega un espacio antes del texto oculto. Además, un test elegía el filtro antes de la hidratación | El texto oculto pasó a «Ver recurso «título»», y el formulario marca `data-enhanced` cuando la mejora está activa; el test lo espera. No eran defectos del producto |

## Pendiente de decisión
- **Taxonomía de temáticas (ADR-0008 §4):** el prototipo y el catálogo no coinciden. Hoy el filtro usa las temáticas reales de los recursos publicados.

## Fuera de alcance o no ejecutado
- **DEV-07:** sitemap y robots definitivos.
- **DEV-11:** entrega del roadmap.
- **DEV-17:** descargas reales y publicación de portadas.
- **NOT RUN, DEV-14:** lector de pantalla, zoom, Safari, Firefox y dispositivos físicos.

## Gates
Sin cambios: ningún recurso aprobado, y siguen pendientes los gates Visual, Captación, Legal y Lanzamiento.

## Siguiente ticket
DEV-07: ayuda, legales en esqueleto, 404, metadata, sitemap y robots generados desde la proyección.
