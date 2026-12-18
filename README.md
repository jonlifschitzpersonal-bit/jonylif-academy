# jonylif academy — aplicación

Aplicación del MVP de prelanzamiento de jonylif academy («Claude Code: De Cero a Experto»). **Estado: design system local (DEV-04).** No hay páginas finales, captación, base de datos, correo ni despliegue.

## Requisitos

| Herramienta | Versión fijada | Dónde |
|---|---|---|
| Node.js | 24.24.0 (LTS) | `.nvmrc`, `engines` (`>=24 <25`), CI |
| npm | 11.x (viene con Node 24) | `engines` |

Con nvm: `nvm install 24.24.0` y, dentro del repo, el shim toma la versión de `.nvmrc`.

## Comandos

```bash
npm ci              # instalación reproducible desde package-lock.json
npm run dev         # desarrollo en http://localhost:3000
npm run lint        # ESLint, 0 warnings permitidos
npm run typecheck   # tsc --noEmit (strict)
npm test            # Vitest (unitarias)
npm run test:db     # integración SQL: PostgreSQL 17 desechable (embebido), migraciones, roles y concurrencia
npm run build       # build de producción
npm run smoke       # levanta el build en :3100, comprueba 200/404/noindex y lo detiene
npm run check:artifacts  # busca material privado en .next/ y public/ (después del build)
npm run test:e2e    # Playwright: build real en :3110 y laboratorio (next dev) en :3210
npm run check       # lint, typecheck, test, test:db, build, check:artifacts, smoke y test:e2e, en orden
npm run db:migrate  # aplica db/migrations a MIGRATION_DATABASE_URL (solo bases locales)
npm run outbox:work # procesa una vez los correos pendientes del outbox (correo fake por defecto)

npm run catalog:project  # regenera src/content/catalog.public.json desde el catálogo privado
npm run catalog:check    # falla si el archivo versionado no coincide con la proyección
```

Para los E2E hace falta Chromium de Playwright: `npx playwright install chromium`.

## Design system y laboratorio (DEV-04)

Los tokens están en `src/styles/tokens.css` (fuente de verdad) y Tailwind los usa a través de `@theme inline` en `src/app/globals.css`. Los componentes están en `src/components/`. El laboratorio de componentes vive en `http://localhost:3000/laboratorio` y **solo existe en `npm run dev`**: `next build` lo excluye (ADR-0006). También muestra el diagnóstico del entorno local (flags y cantidad de recursos publicados).

## Páginas (DEV-05)

- `/`: inicio. `/curso/claude-code`: curso, con el programa por niveles.
- El contenido está en `src/content/academy.ts`; los nombres de los módulos salen del programa académico vigente (ADR-0007).
- La navegación solo muestra destinos operativos (`src/content/site-nav.ts`).

## Recursos (DEV-06)

- `/recursos`, `/recursos/[slug]` y `/recursos/roadmap` leen solo la proyección pública; sin recursos aprobados responden 404 (ADR-0008).
- Para revisarlos con datos ficticios: `npm run dev` y abrir `http://localhost:3000/laboratorio/recursos` (`?vacio=1` muestra el estado vacío; en una ficha, `?descargas=1` simula archivos disponibles).

## Catálogo de recursos (DEV-03)

El sitio solo lee `src/content/catalog.public.json` a través de `@/content/public-catalog`, que lo verifica contra `src/content/approvals.json`. La proyección lee el catálogo **privado** desde `PRIVATE_CATALOG_PATH` (por defecto, la carpeta privada de recursos y, si no está, el paquete hermano: `scripts/lib/private-paths.ts`) y publica un recurso solo si está aprobado, es publicable, tiene licencia, no tiene gates pendientes y tiene aprobación humana para esa versión. Hoy hay **1 recurso publicado**: R03 1.0.0. Detalle en `docs/decisions/ADR-0005-proyeccion-catalogo.md`.

Antes de usar `npm run dev` conviene exportar `NEXT_TELEMETRY_DISABLED=1` (o correr una vez `npx next telemetry disable`) para no enviar telemetría.

## Configuración

Copiar `.env.example` a `.env.local` si hace falta. Todas las variables son de servidor y todas las integraciones vienen **desactivadas** por defecto. `src/server/env.ts` valida la configuración y falla cerrado: por ejemplo, rechaza correo real sin credenciales o producción con correo fake y captación activa.

## Organización

```text
src/app/          rutas (App Router)
src/server/       código solo de servidor (env, DB, captación, verificación, outbox y correo)
scripts/          utilidades de verificación (smoke HTTP)
tests/            pruebas Vitest
docs/decisions/   ADR append-only
docs/progress/    estado del backlog e informes por ticket
.github/workflows CI sin despliegue
```

Las referencias privadas (handoff, catálogo interno, recursos) viven fuera del repo, en `../jonylif-academy/`, y **nunca** se copian acá.

## Ayuda, legales e indexación (DEV-07)

- `/ayuda` está publicada. `/privacidad` y `/terminos` responden 404 hasta que haya texto aprobado en `src/content/legal.ts`.
- `INDEXING_ENABLED=false` por defecto: noindex, `robots.txt` con `Disallow: /` y sitemap vacío. Para activarlo hacen falta `APP_ENV=production`, un `APP_ORIGIN` https con el dominio aprobado y la aprobación del lanzamiento (ADR-0009).

## Base de datos (DEV-08)

- Esquema `academy` en `db/migrations/` (SQL versionado, inmutable una vez aplicado). Modelo, roles y límites en ADR-0010.
- Las pruebas no necesitan Docker ni Supabase: `npm run test:db` crea un PostgreSQL 17 temporal y lo borra al terminar.
- La aplicación se conecta con un rol de login que hereda de `academy_app` (`DATABASE_URL`); nunca con `postgres` ni `service_role`. La migración usa otra credencial.

## Verificación por correo (DEV-10)

- El alta crea, en la misma transacción, un enlace de un solo uso (30 min) y su correo en el outbox. El token se guarda como hash y, mientras espera salir, cifrado con `OUTBOX_ENCRYPTION_KEY` (ADR-0012).
- El correo **no sale desde la petición web**: lo envía `npm run outbox:work`, que se ejecuta a mano en local. En staging lo hará un timer dedicado (DEV-15).
- Con `EMAIL_MODE=fake` (por defecto) no hay red ni correo real. En local o CI, `FAKE_EMAIL_DIR` guarda cada mensaje como JSON para leer el enlace; sin esa variable, el mensaje se descarta. Usar solo direcciones `@example.test`.
- Enlace: `/confirmar?p=curso#<token>`. Abrir la página no confirma nada; confirma el botón «Confirmar mi correo» (`POST /api/confirm`). Recuperación: `?recuperar=1` en la lista de espera (`POST /api/intents/resend`).
- Para probar a mano en local: `.env.local` con `CAPTURE_ENABLED=true`, `DATABASE_URL` de un rol que herede de `academy_app`, `RATE_LIMIT_SECRET`, `OUTBOX_ENCRYPTION_KEY` (`node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`) y `FAKE_EMAIL_DIR=.local-mail`.

## Entrega del roadmap (DEV-11)

- Al confirmar el correo del roadmap, la misma transacción crea el derecho a la guía (por versión aprobada) y una sesión de descarga de 15 min en una cookie `HttpOnly` limitada a `/recursos/roadmap` (ADR-0013).
- `/recursos/roadmap/gracias` muestra el estado real; `/guia` (HTML aislado con CSP `sandbox`) y `/descarga` (PDF) revalidan sesión, derecho, versión y **tamaño y SHA-256** en cada pedido.
- Los archivos aprobados viven en una carpeta privada del servidor (`STORAGE_MODE=filesystem`, `DELIVERY_FILES_DIR` absoluta, fuera de la app), con la forma `<id>/<versión>/<archivo>`. Solo se sirven los del manifiesto `src/server/delivery/manifest.json`, que genera `npm run catalog:project` cuando R00 tiene aprobación de descarga. Hoy está vacío: todo da 404.
- Las pruebas usan una guía y un PDF **sintéticos** (`tests/fixtures/delivery/`), nunca los archivos reales.

## Diagnóstico rápido

- `node --version` dentro del repo debe dar `v24.x`.
- Si `npm run smoke` falla por puerto ocupado: `SMOKE_PORT=3200 npm run smoke`.
- La CI (`.github/workflows/ci.yml`) solo verifica: no despliega ni usa secretos.
