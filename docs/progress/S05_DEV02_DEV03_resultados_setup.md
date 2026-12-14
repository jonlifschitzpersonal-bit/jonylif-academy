# Resultado DEV-02 / DEV-03

**Fecha:** 2026-12-14 · **Sesión:** única, Claude Code, sin equipos ni subagentes.

## Entorno y versiones reales
- Windows 10 Pro 10.0.18363. Git 2.32.0.windows.1 (de 2021; se recomienda actualizarlo). gh 2.103.3.
- Node **24.24.0** y npm **11.21.3**, instalados con nvm (v2.0.1) y tomados del `.nvmrc` del repo. El default global de nvm sigue en 22.23.5.
- Dependencias: next 16.5.1, react/react-dom 19.3.1, typescript 6.0.3, eslint 9.39.5, eslint-config-next 16.5.1, tailwindcss y @tailwindcss/postcss 4.3.5, vitest 5.1.2, zod 4.6.7, @types/node 24.19.5, @types/react 19.3.4, @types/react-dom 19.3.0. Criterios en ADR-0001.
- No hay Docker, Supabase CLI ni psql (afecta a DEV-08).

## Repositorio, ramas y estado
- `D:\Escritorio\jonylif-academy-app` (ADR-0002). Estado inicial: carpeta inexistente; se creó vacía. El paquete de referencias no se modificó.
- `main` arranca con un commit vacío, ya pusheado. Ramas: `feat/DEV-02-scaffold` (scaffold) y `feat/DEV-03-catalogo` (proyección, creada sobre DEV-02).
- Remoto `origin` = repo GitHub público del propietario (ADR-0004). El credential helper es local al repo y usa la cuenta personal.
- El primer push de las ramas fue rechazado porque al token de `gh` le faltaba el scope `workflow`. El propietario lo autorizó, se subieron las ramas y se abrieron los PR #1 (DEV-02 → `main`) y #2 (DEV-03, apilado sobre DEV-02).

## Decisiones nuevas
ADR-0001 (stack y versiones), ADR-0002 (ubicación del repo), ADR-0003 (Node 24), ADR-0004 (remoto público y push automático) y ADR-0005 (proyección del catálogo).

## Archivos
- DEV-02: `package.json`, `package-lock.json`, `.nvmrc`, `.gitattributes`, `.gitignore`, `.env.example`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `.github/workflows/ci.yml`, `src/app/{layout,page,not-found}.tsx`, `src/app/globals.css`, `src/server/env.ts`, `scripts/smoke-http.ts`, `tests/unit/env.test.ts`, `CLAUDE.md`, `README.md`, `docs/decisions/*`, `docs/progress/*`.
- DEV-03: `src/domain/catalog/{schema,private-schema,projection,verify}.ts`, `src/content/{approvals.json,catalog.public.json,public-catalog.ts}`, `scripts/project-catalog.ts`, `scripts/check-artifacts.ts`, `scripts/lib/artifact-scan.ts`, `tests/fixtures/catalog.ts`, `tests/catalog/*.test.ts`. También se modificaron `src/app/page.tsx` (contador de publicados), `eslint.config.mjs` (imports prohibidos), `package.json` (scripts) y `ci.yml` (paso `check:artifacts`).

## Comandos ejecutados (locales, resultados reales)
| Comando | Exit | Resultado |
|---|---|---|
| `npm install` (genera el lockfile) | 0 | 386 paquetes, 0 vulnerabilidades; aviso de deprecación de eslint 9 (ADR-0001) |
| borrar `node_modules` y `.next` + `npm ci` | 0 | 384 paquetes, 0 vulnerabilidades |
| `npm run lint` | 0 | 0 errores, 0 warnings (`--max-warnings=0`) |
| `npm run typecheck` | 0 | `tsc --noEmit` strict, sin errores |
| `npm test` | 0 | 4 archivos, 58/58 tests |
| `npm run build` | 0 | `/` dinámica, `/_not-found` estática |
| `npm run check:artifacts` | 0 | 149 archivos de `.next` (sin cache); 51 marcadores; sin hallazgos |
| `npm run smoke` | 0 | `/` 200, `/no-existe` 404, `/recursos/borrador-inexistente` 404, todas con `x-robots-tag: noindex, nofollow`; servidor detenido y puerto 3100 libre |
| `npm run catalog:check` | 0 | Publicados 0 · Excluidos 7 (R00, R02–R06, R09: draft, publishable=false, sin licencia, gates pendientes, sin aprobación) |
| `npm run check` (todo, después de `npm ci` limpio) | 0 | regresión completa |
| CI simulada sin catálogo privado | 0 | tests 57 + 1 skip (el test del catálogo real); escaneo con 6 marcadores estáticos; `catalog:check` sale con 2 y no genera nada |
| Sonda de lint: `src/app` importando la proyección | 1 | `no-restricted-imports` la bloquea (esperado); la sonda se borró |

**Defecto encontrado y corregido:** en la primera pasada, `check:artifacts` falló porque el nombre de campo `release_gates_pending` llegaba a un chunk de servidor. Se corrigió separando `private-schema.ts` (ADR-0005 §7) y la nueva corrida quedó limpia. Las pruebas no se tocaron para hacerlo pasar.

## Criterios de aceptación
| ID | Estado | Evidencia |
|---|---|---|
| SET-01 | PASS | Carpeta nueva y vacía; paquete intacto; ramas registradas |
| SET-02 | PASS | Versiones en ADR-0001; lockfile generado por npm; `npm ci` limpio |
| SET-03 | PASS | lint, typecheck, test y build con exit 0 |
| SET-04 | PASS | Smoke 200/404 sobre `next start`; servidor detenido |
| SET-05 | PASS | `.env.example` sin valores; flags en false; `env.ts` fail closed y testeado; escaneo de secretos y emails sobre los archivos rastreados sin hallazgos |
| SET-06 | PASS | CI configurada sin deploy, `permissions: contents: read`, acciones fijadas por SHA. **CI remota en verde:** PR #1 run 49405755290 (45 s) y PR #2 run 49405770151 (30 s). En el log del #2: `npm ci` con 0 vulnerabilidades, 57 tests + 1 skip (el del catálogo privado, que no está en CI), escaneo de 149 archivos con 6 marcadores y sin hallazgos, smoke 200/404/404 con noindex |
| SET-07 | PASS | Sin VPS, SSH, Supabase, Resend, gastos ni funcionalidades fuera de alcance. El único servicio externo fue el push a GitHub, autorizado por el propietario, que solo subió `main` vacío |
| PUB-01 | PASS | `catalog.public.json` = `{"schema_version":1,"resources":[]}`; el test contra el catálogo real da 0 publicados |
| PUB-02 | PASS | Fixtures sintéticos: un aprobado publica; borrador, estado desconocido, sin licencia, gates, metadatos, sin aprobación, otra versión y alcance incorrecto se excluyen |
| PUB-03 | PASS (con límite) | Test de allowlist con marcador sintético; escaneo de `.next` limpio con 51 marcadores; ESLint impide importar material privado. Límite: un escaneo de cadenas no prueba la imposibilidad de una fuga |
| PUB-04 | PASS | 9 variantes de path o URL inseguros, slugs e ids duplicados o inválidos rechazados; relacionados filtrados; sin descargas activas; R00 sin descarga directa |
| PUB-05 | PASS / **pendiente DEV-06/07** | Tests de proyección y escáner (no vacuo: detecta marcadores plantados). Quedan para DEV-06/07 el 404 HTTP de fichas `/recursos/[slug]` para slugs no publicados, que `sitemap.xml` y `robots` salgan de la proyección, y repetir el escaneo con páginas reales |
| PUB-06 | PASS | `catalog:check` y `check:artifacts` fallan cerrado; la CI incluye `check:artifacts`; los originales no se tocaron; la regresión de DEV-02 pasa |

## Riesgos, limitaciones y controles aplazados
- ESLint 9 está deprecado; ESLint 10 queda bloqueado por los plugins de `eslint-config-next` (ADR-0001).
- En CI no hay catálogo privado, así que el escaneo usa 6 marcadores. Los 45 derivados solo se aplican en local: antes de cada publicación hay que correr `check:artifacts` en local.
- El repo es público (ADR-0004): el copy que llegue en DEV-05 queda visible antes de aprobarse.
- Los commits se firman con el email personal configurado en git. Se puede cambiar por el noreply de GitHub si el propietario lo prefiere.
- Telemetría de Next: desactivada en scripts y CI (`NEXT_TELEMETRY_DISABLED=1`); `npm run dev` manual requiere exportarla (README).

## Confirmaciones
- No hubo despliegue, SSH al VPS, correo real, cuentas ni cambios en servicios externos, salvo el push a GitHub autorizado.
- Trabajo directo en una única sesión, sin equipos ni subagentes.

## Estado
- **DEV-02:** implementado y verificado en local y en CI remota. Pendiente: la revisión del propietario y el merge del PR #1.
- **DEV-03:** implementado y verificado en local y en CI remota. Pendiente: la revisión del propietario y el merge del PR #2. Los controles HTTP y de sitemap pasan a DEV-06/07.

## Siguiente tarea
1. Revisión del propietario de DEV-02/03 → **DEV-04** (tokens, layout, fuentes, componentes base), que depende de DEV-02.
