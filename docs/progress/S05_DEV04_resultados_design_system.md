# Resultado DEV-04 — Design system y layout

**Fecha:** 2026-12-14 · **Rama:** `feat/DEV-04-design-system` · **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `9200a16` (DEV-02 y DEV-03 mergeados, CI de `main` en verde). Versiones sin cambios respecto de ADR-0001. Se agregan `@playwright/test` 1.66.0 y `@axe-core/playwright` 4.14.1, y Chromium headless shell v1259 para Playwright.

## Qué se implementó
- **Tokens y estilos:** `src/styles/{tokens,base,components}.css` y `@theme inline` en `globals.css` (ADR-0006 §1).
- **Fuentes:** `src/styles/fonts.ts` con `next/font/google`: Instrument Serif normal e itálica, Inter y JetBrains Mono (ADR-0006 §2).
- **Layout:** skip link, `SiteHeader` con `HeaderNav` (menú mobile accesible), `<main id="main">` y `SiteFooter`. Logo y favicon copiados byte a byte de S01 P06 (mismo SHA-256).
- **Componentes:** Button/ButtonLink (primary, secondary y dark; disabled; loading con `aria-busy` y sin doble envío), TextLink (claro/oscuro), Section/Eyebrow/Note, Hero, Stats, Accordion (details/summary), Breadcrumbs y NotFound.
- **Navegación:** registro con habilitación por ticket o gate; hoy sin ítems activos (ADR-0006 §4).
- **Laboratorio local:** `/laboratorio`, solo en `next dev` (ADR-0006 §5).

## Comandos y resultados
| Comando | Exit | Resultado |
|---|---|---|
| `npm run lint` | 0 | 0 errores, 0 warnings |
| `npm run typecheck` | 0 | sin errores |
| `npm test` (Vitest) | 0 | 61/61 |
| `npm run build` | 0 | rutas `/`, `/_not-found` y `/icon.svg`; **no** aparece `/laboratorio` |
| `npm run check:artifacts` | 0 | 52 marcadores (incluye el del laboratorio); sin hallazgos |
| `npm run smoke` | 0 | `/` 200; `/no-existe`, `/recursos/borrador-inexistente` y `/laboratorio` 404; todas con noindex |
| `npm run test:e2e` (Playwright, Chromium) | 0 | **37/37** |

**Regresión final:** después de borrar `node_modules`, `.next` y `test-results`: `npm ci` (exit 0, 0 vulnerabilidades) y `npm run check` (exit 0). Resultado: Vitest 61/61, escaneo de 207 archivos sin hallazgos, smoke OK, Playwright 37/37. Los servidores de prueba se detuvieron al terminar.

## Criterios UI
| ID | Estado | Evidencia |
|---|---|---|
| UI-01 | PASS (con gate) | Tokens centralizados, sin hex fuera de `tokens.css` salvo los swatches del laboratorio, que leen variables. Fuentes autorizadas (OFL) cargadas desde el propio origen; el E2E comprueba Instrument Serif e Inter cargadas y en el H1. Capturas en `evidence/dev-04/`. Desviación de tracking documentada (ADR-0006 §3): **requiere OK visual del propietario** |
| UI-02 | PASS | Variantes y estados en el laboratorio; props tipadas; ningún componente lee datos privados (regla ESLint de DEV-03) |
| UI-03 | PASS (automático) / pendiente DEV-14 (manual) | E2E: skip link como primer Tab, foco en `main`, foco visible de 3px, menú con `aria-expanded`, Escape y retorno del foco, acordeón con Enter y Espacio, reduced motion sin transiciones, axe WCAG 2.1 A/AA sin violaciones (incluye contraste en claro y oscuro) a 390 y 1440. **No ejecutado:** lector de pantalla real, zoom 200/400 %, Safari, Firefox y dispositivos físicos (DEV-14) |
| UI-04 | PASS | Sin overflow horizontal a 320, 360, 390, 768, 1024 y 1440 en `/`, en el 404 y en el laboratorio (18 casos) |

## Revisión visual y defectos
| ID | Severidad | Hallazgo | Estado |
|---|---|---|---|
| V-01 | Media | Con Instrument Serif real, el `-0.04em` del prototipo pegaba las palabras de los títulos | Corregido: -0.01em y leading de marca (ADR-0006 §3). Pendiente de OK del propietario |
| V-02 | Baja | `.hero p` agrandaba el eyebrow del hero (20px en vez de 11px) | Corregido con `.hero-lead`; test de regresión agregado |
| C-01 | Media | `next dev` generó un `AGENTS.md` con instrucciones para agentes (contra la regla de sesión única) | Desactivado en `next.config.ts` y archivo borrado; verificado que no se regenera (ADR-0006 §8) |
| T-01 | — | Selector ambiguo en dos tests (el botón «Acción» aparece en superficie clara y oscura) | Ajustado a `.first()`; no ocultaba ningún defecto |

Comparación con `qa/capturas/inicio-1440.png`: el header, el ritmo del hero, los botones y el eyebrow coinciden en estructura. Diferencias esperadas: la tipografía (el prototipo usaba una fuente de reemplazo), la navegación oculta porque todavía no hay destinos, y el contenido de la home, que llega en DEV-05.

## Pendiente
- OK visual del propietario sobre el tracking (V-01) y el gate Visual: logo y retrato definitivos.
- Accesibilidad manual y cross-browser (DEV-14).
- Componentes de biblioteca y formularios (DEV-06).

## Confirmaciones
No hubo despliegue, SSH, correo, cuentas ni servicios externos, salvo GitHub (autorizado) y la descarga de fuentes de Google Fonts y de Chromium de Playwright en desarrollo y build. Trabajo directo, sin subagentes.
