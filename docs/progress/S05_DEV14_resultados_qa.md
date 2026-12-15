# Resultado DEV-14: QA transversal, accesibilidad, compatibilidad, rendimiento y seguridad

**Fecha:** 2026-12-15. **Rama:** `feat/DEV-14-qa-transversal`. **Sesión:** única, sin equipos ni subagentes.

## Punto de partida
`main` en `73e9e82`, con DEV-13 mergeado (PR #12). En esta rama DEV-13 pasa a HECHO y ADR-0015 a «Aprobada (PR #12)».

**Línea base reproducida antes de tocar nada** (`npm run check` sobre `main`): PASS, con 248 unitarias, 110 de base y 173 E2E aprobadas, más 3 omitidas a propósito (eventos del navegador, que exigen un build con analítica).

El propietario aprobó el plan con tres decisiones:
1. descargar Firefox y WebKit de Playwright;
2. Lighthouse como dependencia de desarrollo fijada;
3. ninguna prueba humana en este ticket: se preparan los guiones y quedan como gates pendientes.

## Qué se hizo
El detalle está en ADR-0016.

- **14A · Funcional, visual, SEO y seguridad**
  - Política de contenido (CSP) del sitio, solo propio origen y sin `eval`. Zod pasa a modo `jitless` (`src/domain/zod.ts`) y una regla de ESLint impide importarlo directo.
  - `tests/e2e/prod/seguridad.spec.ts`:
    - 28 rutas de secretos, código, build, fixtures, informes y laboratorio responden 404 sin contenido interno;
    - cabeceras y CSP en cada página, sin violaciones al navegar;
    - scripts del cliente sin mapas de fuente ni configuración del servidor;
    - entradas de la URL no reflejadas.
  - `tests/e2e/capture/seguridad.spec.ts`:
    - 413, JSON mal formado y origen ajeno en las 5 APIs;
    - un canario de correo y de los 3 enlaces del recorrido completo que no aparece en el registro, la analítica, la cola, los límites ni la idempotencia.
  - `check:artifacts` controla también que `.next/static` no tenga mapas ni configuración del servidor.
  - `npm run check:secrets`: escaneo de credenciales y correos reales en los archivos versionados. También se escaneó el historial completo (ver Pruebas).
  - Comparación visual con las 6 capturas del prototipo (ver abajo).
- **14B · Accesibilidad, compatibilidad y rendimiento**
  - axe con WCAG 2.2 A/AA en todas las pruebas que ya lo usaban (incluye tamaño mínimo de objetivo).
  - `tests/e2e/prod/accesibilidad.spec.ts`:
    - zoom de página al 200 % y 400 %, letra al 200 % y espaciado de texto 1.4.12;
    - recorrido completo con Tab: foco visible, no tapado, con contraste de al menos 3:1 y sin trampas;
    - movimiento reducido;
    - contraste en hover;
    - inventario de objetivos táctiles.
  - `tests/e2e/capture/teclado.spec.ts`: recorrido principal y recuperación solo con teclado, contra el backend real.
  - Firefox y WebKit de escritorio, y emulación de Pixel 7 e iPhone 15: `npm run test:e2e:cross`, incluido en `check`.
  - `npm run perf:lab`: Lighthouse, 3 corridas por ruta en móvil y escritorio.
- **14C · Protocolo UX y cierre**
  - Guiones en `docs/qa/`: usuarios con ficha de observación, lector de pantalla y dispositivos físicos.
  - Este informe.

## Archivos
- **Nuevos:**
  - código: `src/domain/zod.ts`, `src/domain/analytics/version.ts`
  - scripts: `scripts/{scan-secrets,perf-lab}.ts`, `scripts/lib/secret-scan.ts`
  - pruebas: `tests/unit/secret-scan.test.ts`, `tests/e2e/prod/{seguridad,accesibilidad}.spec.ts`, `tests/e2e/capture/{seguridad,teclado}.spec.ts`
  - documentación: `docs/qa/guion-{usuarios,lector-pantalla,dispositivos}.md`, ADR-0016, `docs/progress/evidence/dev-14/`
- **Modificados:**
  - configuración: `next.config.ts` (CSP), `eslint.config.mjs`, `playwright.config.ts`, `package.json` y `package-lock.json` (Lighthouse 13.8.0)
  - código: 8 módulos que importaban `zod` directo y `src/components/analytics/send.ts`
  - scripts: `scripts/check-artifacts.ts`, `scripts/lib/artifact-scan.ts`, `scripts/e2e-capture-server.ts` (carpeta propia opcional)
  - pruebas: `tests/e2e/helpers.ts`, `tests/e2e/{prod/layout,lab/components,capture/novedades}.spec.ts`, y el marcador de valor sintético en `tests/unit/{env,migrate,email}.test.ts`
  - documentación: ADR-0015 (estado), índice de ADR, backlog

## Matriz QA-01 a QA-16

| ID | Estado | Evidencia |
|---|---|---|
| QA-01 | PASS | `npm run check` completo reproducible (ver Pruebas). Versiones fijadas y lockfile |
| QA-02 | PASS | BE-01 a BE-20 siguen cubiertos por las suites de base, unitarias y E2E (mapeo abajo) y pasan. Solicitudes independientes por propósito y ningún éxito sin 2xx del backend |
| QA-03 | PASS (alcance automático) | Recuperación neutral y con espera, límites, carreras y replays (base), GET sin efecto, sin conexión, error del servicio, cuerpo de 256 KiB, origen ajeno. Red lenta real: manual en el guion de dispositivos |
| QA-04 | PASS | 28 rutas por HTTP, build del cliente sin mapas ni configuración, artefactos sin material privado, sitemap vacío, laboratorio fuera del build |
| QA-05 | PASS | Vistas publicadas por 6 anchos, estados de captación por 6 anchos y laboratorio (matriz de vistas abajo). Sin desbordes ni texto fuera de la ventana, también con zoom y espaciado |
| QA-06 | PASS, con diferencias conocidas | Comparación con las 6 capturas del prototipo. Diferencias ya aprobadas en DEV-05/06/07/09: fuente real (V-01) y destinos cerrados ocultos. Sigue pendiente el gate Visual (logo y retrato reales) |
| QA-07 | PASS (automático) · NOT RUN (físicos) | Chromium 160, Firefox 162 y WebKit 27.2 de Playwright 1.66, más emulación de Pixel 7 e iPhone 15: 880 pruebas aprobadas y 24 omitidas con motivo. Safari comercial, iPhone y Android físicos: sin ejecutar (guion listo) |
| QA-08 | PASS | axe WCAG 2.0/2.1/2.2 A/AA sin violaciones en páginas, estados de formularios, confirmación, baja, entrega (laboratorio) y componentes, en los 5 entornos |
| QA-09 | PASS (Chromium y Firefox) | Tab completo sin trampas en 4 páginas, recorrido principal y recuperación solo con teclado, menú con Escape, acordeón, skip link. En WebKit los enlaces no se enfocan con teclado: es del motor y queda para Safari real |
| QA-10 | PASS | Contraste (axe, también en hover y en el foco a 3:1 medido), zoom 200/400 %, letra 200 %, espaciado 1.4.12, movimiento reducido, objetivos (2.5.8 por axe; 2 por debajo de 44 px, ver D-05) |
| QA-11 | BLOCKED | No hay lector de pantalla ni persona asignada. Guion en `docs/qa/guion-lector-pantalla.md`. Ninguna prueba automática lo reemplaza |
| QA-12 | PASS (laboratorio) · NA (campo) | Lighthouse 13.8.0, 3 corridas: rendimiento, accesibilidad y buenas prácticas en 100; LCP móvil ~0,76 s; CLS 0; TBT ≤ 39 ms. JS de las páginas informativas: 150 KiB, dentro de 200 tras corregir D-02. Campo: NA hasta publicar |
| QA-13 | PASS | Título y descripción únicos, español, sin canonical ni OG mientras no hay dominio aprobado, 404 real, sitemap vacío, `noindex` en todo. SEO de Lighthouse 66: el único descuento es `is-crawlable`, por el `noindex` intencional |
| QA-14 | PASS | CSP y cabeceras, caché, límites de cuerpo, origen, canarios de datos personales, escaneo de secretos (árbol e historial), `npm audit` con 0 vulnerabilidades. Un escaneo limpio no certifica seguridad. TLS, proxy, HSTS, firewall y backups: P05 |
| QA-15 | BLOCKED | Sin sesiones con usuarios (decisión del propietario). Guion y ficha en `docs/qa/guion-usuarios.md`. El gate UX sigue pendiente |
| QA-16 | PASS | Este informe: comandos, resultados, defectos con severidad, gates y pendientes. Sin despliegue |

### BE-01 a BE-20 (regresión)
| BE | Dónde se prueba |
|---|---|
| 01 | `tests/db/migrations.test.ts`, `tests/unit/migrate.test.ts` |
| 02 | `tests/db/permissions.test.ts` |
| 03 | `tests/unit/intents-http.test.ts`, `verification-http.test.ts`, `analytics-http.test.ts`; E2E `capture/lista-de-espera` y `capture/seguridad` |
| 04, 07, 10 | `tests/db/concurrency.test.ts`, `intents.test.ts`, `verification.test.ts`; E2E de doble clic y reintento |
| 05 | `tests/db/intents.test.ts`, `invariants.test.ts` |
| 06, 08, 09 | `tests/db/verification.test.ts`; E2E `capture/verificacion` |
| 11, 12 | `tests/db/verification.test.ts` (procesador y cola), `tests/unit/email*.test.ts` |
| 13, 14 | `tests/db/delivery.test.ts`, `tests/unit/delivery.test.ts`; E2E `prod/entrega` |
| 15 | `check:artifacts`, E2E `prod/recursos` y `lab/recursos` |
| 16, 17 | `tests/db/marketing.test.ts`; E2E `capture/novedades` |
| 18 | E2E `lab/flujos` y `capture/*` (estados, foco, sin éxito falso) |
| 19 | E2E `capture/lista-de-espera` (BE-19) y canario de `capture/seguridad`; `tests/db/analytics.test.ts` |
| 20 | `npm run check` |

### Matriz de vistas (`views.json`: 24 vistas)
| Grupo | Vistas | Cómo se prueba hoy |
|---|---|---|
| Publicadas por defecto | inicio, curso, ayuda, no-encontrado | Build real, 6 anchos, axe, zoom, espaciado, teclado, 5 entornos |
| Captación (build con base desechable) | registro-curso, verificar-curso, resultado-curso, recuperar-curso | 6 anchos y axe por estado, más teclado |
| Biblioteca y fichas | recursos y las 6 fichas (R02 a R09) | Solo en el laboratorio, con kits ficticios: no hay recursos publicados y en producción son 404 |
| Roadmap | roadmap, registro-, verificar-, resultado- y recuperar-roadmap | Laboratorio (R00 en borrador; en producción, 404) |
| Internas | componentes, laboratorio | Laboratorio, 6 anchos y axe; nunca en el build |
| Legales | privacidad, términos | NA: responden 404 hasta el gate Legal |

## Comparación visual
Se revisaron las capturas del prototipo (`qa/capturas/`, fuera del repo: inicio y curso a 1440 px; ayuda, ficha R03 y registro a 390 px; 404 a 1440 px) contra las del build. Jerarquía, orden, superficies, tarjetas e ilustraciones coinciden.

Las diferencias son las ya aprobadas:
- sin la barra de revisión interna;
- sin «Recursos gratuitos» ni CTA de lista de espera mientras están cerrados;
- corte de línea de los títulos por la fuente real (V-01).

La CSP y el cambio de Zod no alteran nada visible.

Capturas del build en `docs/progress/evidence/dev-14/`.

## Pruebas
| Prueba | Resultado |
|---|---|
| `npm run check` completo (lint, secretos, typecheck, unitarias, base, build, artefactos, smoke, E2E Chromium y E2E cross) | **PASS** (commit `bbc2928`). La primera corrida final falló por D-08; corregido y repetido entero |
| Unitarias | 266 (18 nuevas del escaneo de secretos) |
| E2E Chromium (`test:e2e`) | 252 aprobadas y 3 omitidas (eventos del navegador: exigen build con analítica) |
| E2E cross (`test:e2e:cross`) | 880 aprobadas y 24 omitidas con motivo: enlaces con Tab en WebKit y teclado físico en emulación móvil |
| Build con analítica encendida y CSP | **PASS**. Los 3 E2E de eventos del navegador (omitidos en el build por defecto) aprobados, sin violaciones de CSP y con scripts del cliente limpios. Después se restauró el build por defecto |
| Lighthouse (3 corridas, máquina sin otras pruebas en paralelo) | `evidence/dev-14/rendimiento-laboratorio.md` |
| Escaneo de secretos del historial (`git log --all -p`, 30 514 líneas agregadas) | 7 coincidencias, todas valores sintéticos de pruebas ya marcados; ningún secreto real |
| `npm audit` | 0 vulnerabilidades (478 paquetes) |

**Quedó sin ejecutar:**
- lector de pantalla (QA-11, BLOCKED);
- usuarios (QA-15, BLOCKED);
- Safari comercial, iPhone y Android físicos (QA-07, NOT RUN);
- datos de campo (QA-12, NA);
- todo lo de infraestructura real (P05).

## Defectos
| ID | Sev. | Hallazgo | Estado |
|---|---|---|---|
| D-01 | P2 | El sitio no tenía política de contenido (CSP) | **Corregido:** CSP propia, probada en 5 entornos |
| D-02 | P2 | Las páginas informativas cargaban Zod entero aunque la analítica estuviera apagada: 242 KiB de JS frente al presupuesto propuesto de 200 | **Corregido:** la versión del esquema va en un módulo sin Zod; 150 KiB. Regresión cubierta por el control de violaciones de CSP y la medición |
| D-03 | P2 | Con la CSP, Zod registraba una violación al probar `Function("")` (sin romper nada) | **Corregido:** modo `jitless` y regla de ESLint |
| D-04 | — | 7 fallas en Firefox y WebKit eran supuestos de las pruebas, no defectos (motor, consola, tiempo, base compartida) | **Corregidas en las pruebas**, cada una con su motivo; ninguna aserción de Chromium se relajó |
| D-05 | P2 | «Inicio» en las migas mide 32×15 px: cumple 2.5.8 por espaciado, pero queda lejos de los 44 px preferidos | Abierto: agrandar el área de toque sin cambio visual. Requiere OK de diseño |
| D-06 | P2 | H1, H2 y eyebrow con tamaños en px: escalan con el zoom (cumplen 1.4.4), pero no con el tamaño de letra preferido del navegador | Abierto: pasar a `rem` en una revisión de tokens con ADR |
| D-07 | P2 | El formulario carga 248 KiB de JS (Zod para validar en el navegador) | Abierto: el presupuesto es para páginas informativas; reevaluar si se valida solo el formato del correo sin Zod en el cliente |
| D-08 | — | La primera corrida final falló una vez: axe midió el botón de «Solicita un nuevo enlace» a mitad de la transición de deshabilitado a habilitado (#b8b3ab sobre #76726c, colores intermedios exactos entre ambos estados). No es un defecto de contraste: los dos estados finales pasan | **Corregido en las pruebas:** `expectNoAxeViolations` espera a que terminen las animaciones finitas. 15 de 15 repeticiones aprobadas a 320, 360 y 390 px |

Ningún P0 ni P1 abierto.

## Decisiones nuevas
- **ADR-0016**, de la 1 a la 7.
- **D-S05-10:** el presupuesto de JS de 200 KiB para páginas informativas se cumple medido. Retención y alertas siguen como propuesta.

## Impacto
- **Para el público:** la CSP agrega protección sin cambios visibles, y las páginas informativas pesan 92 KiB menos de JS.
- **Para el desarrollo:** `npm run check` tarda alrededor de 8 minutos más por la suite cross. `perf:lab` queda aparte.
- Flags sin cambios, todos apagados por defecto: captación, novedades, analítica, entrega de R00 e indexación.

## Gates pendientes
- **Accesibilidad:** lector de pantalla (QA-11) y Safari con teclado.
- **Compatibilidad:** Safari comercial, iOS y Android físicos, y red lenta real.
- **UX:** sesiones formativas con 5 a 8 personas (QA-15).
- **Visual:** logo y retrato reales aprobados.
- **P05:** HSTS, proxy, TLS, nonce de CSP, backups, smoke en staging y Core Web Vitals de campo.
- **Legal, Curso, R00, kits y Publicación:** sin cambios.

## Siguiente paso
Con la revisión del propietario: DEV-14 a HECHO, quedando QA-07 (físicos), QA-11 y QA-15 como gates abiertos. DEV-15 (staging privado, P05) **no empieza sin aprobación explícita**.
