# ADR-0005 — Proyección pública del catálogo (DEV-03)

- **Fecha:** 2026-12-14 · **Aprobador:** pendiente de revisión del propietario (implementa D-S05-05 y S05_P01 V3 §10) · **Estado:** implementada

## Decisión
1. **Fuente privada fuera del repo.** `scripts/project-catalog.ts` lee el catálogo interno S03 desde `PRIVATE_CATALOG_PATH` o, por defecto, desde el paquete hermano. Nunca lo copia.
2. **Aprobación humana separada**, por recurso **y versión**, en `src/content/approvals.json`, con alcances `listing` y `download`. Hoy está vacía. Cambiar el estado del catálogo privado no alcanza para publicar.
3. **Condición conjunta, fail closed.** Para publicar hacen falta `status=approved`, `publishable=true`, licencia, cero gates pendientes, metadatos completos y aprobación de listado para esa versión. Si falta algo, el recurso se excluye y se muestra el motivo, solo en consola.
4. **Errores de integridad abortan** la proyección: ids o slugs inválidos o duplicados (en todo el catálogo, borradores incluidos), aprobaciones duplicadas, paths inseguros, archivos sin tamaño o checksum, y `tutorial_url` que no sea https.
5. **Allowlist estricta** de salida (Zod `.strict()`). Nunca salen `assets`, `qa`, `status`, `publishable`, `release_gates_pending`, `route_proposed`, `download_url` ni paths privados. Las descargas se publican como `/descargas/<slug>/<versión>/<archivo>` con su tamaño y sha256, solo con alcance `download`. **R00 nunca tiene descarga directa**: su entrega completa va por el flujo protegido de DEV-11.
6. **El sitio solo lee `@/content/public-catalog`**, que vuelve a verificar el JSON versionado contra las aprobaciones cuando se importa. Si alguien edita el JSON a mano, el build y los tests fallan. ESLint prohíbe que `src/app`, `src/components`, `src/content` y `src/features` importen la proyección, el esquema privado, `scripts/`, `tests/` o rutas del paquete.
7. **El esquema de entrada privada vive aparte** (`private-schema.ts`). La primera versión lo tenía en el mismo módulo que el esquema público, y `check:artifacts` detectó el nombre de campo `release_gates_pending` dentro de un chunk de servidor. No era un dato de un recurso, pero describía la forma interna. Se separó, y el escaneo quedó limpio.

## Alternativas descartadas
- Filtrar el catálogo privado en runtime: está prohibido por S05_P01 §4/§10 («no el catálogo privado filtrado por JavaScript»).
- Usar solo el booleano `publishable`: está prohibido por P01B §5.1.

## Limitaciones
- El escaneo de artefactos busca cadenas: no prueba que una fuga sea imposible. En CI no hay catálogo privado, así que usa solo 6 marcadores estáticos y sintéticos; los 45 marcadores derivados se aplican únicamente en local.
- `ROUTE_SLUG_ALLOWLIST` excluye el slug `roadmap`, porque `/recursos/roadmap` es una ruta pública prevista. Su título, sus archivos y sus checksums siguen siendo marcadores.
- Si en DEV-05 se aprueba copy promocional que repita textos de un recurso en borrador (por ejemplo, el título del roadmap), habrá que agregar un allowlist explícito y aprobado; no se debe relajar el escáner.
