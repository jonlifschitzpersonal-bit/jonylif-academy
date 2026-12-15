# ADR-0016 — QA transversal: motores, política de contenido, seguridad y rendimiento (DEV-14)

- **Estado:** Implementada, en revisión (DEV-14)
- **Fecha:** 2026-12-15
- **Contexto:** S05_P04 §8–§12 (QA-01 a QA-16); `specs/release-gates.md` del handoff. CLAUDE.md: sin dependencias pesadas sin justificar, sin `--force`, sin servicios externos.
- **Aprobación del plan:** el 2026-12-15 el propietario aprobó:
  1. descargar Firefox y WebKit de Playwright;
  2. Lighthouse como dependencia de desarrollo fijada;
  3. ninguna prueba humana en este ticket: quedan guiones y gates pendientes.

## Decisiones

1. **Motores y emulación.**
   - `npm run test:e2e` sigue en Chromium.
   - `npm run test:e2e:cross` corre las mismas suites de producción, captación y laboratorio en Firefox y WebKit de escritorio, y las de producción y captación en emulación de Pixel 7 (Chromium) e iPhone 15 (WebKit).
   - `npm run check` corre las dos.
   - Las pruebas de analítica corren solo en Chromium: el servidor no depende del motor, y sus conteos por campaña de una lista cerrada se sumarían entre corridas paralelas.
   - **Emulación no es dispositivo:** Safari comercial y dispositivos físicos quedan para la revisión manual (`docs/qa/guion-dispositivos.md`).
2. **Diferencias de motor que no son del sitio.** Se documentan en la prueba y no se corrigen en el producto:
   - WebKit de Playwright no enfoca enlaces con el teclado (ni Tab ni Option+Tab), igual que Safari con la preferencia del sistema apagada. Las pruebas que recorren enlaces con Tab se omiten en WebKit con el motivo `LINKS_NOT_TABBABLE`.
   - Firefox informa 2,5 px para un contorno de 3 px.
   - Firefox no anota en la consola las respuestas de fetch con error.
3. **Política de contenido (CSP) del sitio.**
   - Solo el propio origen: `default-src 'self'`, más `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` y `frame-ancestors 'none'`; ninguna fuente externa.
   - `script-src` y `style-src` admiten `'unsafe-inline'` porque Next.js inyecta scripts de hidratación sin nonce y las páginas son estáticas. **Alternativa descartada por ahora:** nonce por pedido, que obliga a renderizar cada página en el servidor (más carga en el VPS y sin caché estática); se reevalúa en P05 junto con HSTS y el proxy.
   - No se aplica en `next dev` (necesita eval) ni a la guía de R00, que ya tiene su política estricta con hashes y sandbox (ADR-0013).
   - **Sin `'unsafe-eval'`.** Zod 4 probaba `Function("")` para compilar validadores y el navegador lo registraba como violación. `src/domain/zod.ts` lo configura en modo `jitless` y una regla de ESLint impide importar `zod` directo.
4. **Revisión de seguridad automatizada.**
   - `tests/e2e/prod/seguridad.spec.ts`:
     - acceso directo por HTTP a 28 rutas de secretos, código, migraciones, fixtures, informes, build y laboratorio (todas 404 y sin contenido interno);
     - cabeceras y CSP en cada página;
     - ninguna violación de CSP al navegar;
     - scripts del cliente con caché inmutable, sin mapas de fuente y sin configuración del servidor;
     - entradas de la URL no reflejadas como HTML.
   - `tests/e2e/capture/seguridad.spec.ts`:
     - límite de 413 con 256 KiB, JSON mal formado y origen ajeno en las 5 APIs;
     - un canario de correo y enlaces en un recorrido completo, que no aparece en el registro del servidor, la analítica, la cola ni los límites.
   - `check:artifacts` controla además que `.next/static` no tenga mapas de fuente ni nombres de configuración del servidor. Los mapas del servidor (`.next/server`) existen, no se sirven y se escanean por material privado.
   - `npm run check:secrets` (`scripts/scan-secrets.ts`) revisa los archivos versionados en busca de credenciales conocidas y de correos fuera de los dominios de ejemplo; nunca imprime el valor. Un valor sintético que parece real se marca en su línea con `secret-scan: sintético`.
   - `npm audit` se corre y se informa; no se actualiza en masa.
5. **Accesibilidad automatizada.**
   - axe pasa a incluir las reglas WCAG 2.2 A/AA (`wcag22a` y `wcag22aa`, entre ellas el tamaño mínimo de objetivo) en todas las pruebas que ya lo usaban.
   - `tests/e2e/prod/accesibilidad.spec.ts`:
     - zoom de página al 200 % y 400 %, letra al 200 % y espaciado de texto 1.4.12, sin recortes ni texto fuera de la ventana;
     - recorrido completo con Tab: foco visible de al menos 2 px, contraste del contorno de al menos 3:1 contra su fondo, sin tapar y sin trampas;
     - movimiento reducido;
     - contraste en hover;
     - inventario de objetivos menores a 44×44 px (evidencia, no fallo).
   - `tests/e2e/capture/teclado.spec.ts`: recorrido principal y recuperación solo con teclado, contra el backend real.
   - **No certifica conformidad:** el lector de pantalla (QA-11) queda pendiente de una persona.
6. **Rendimiento de laboratorio.**
   - `npm run perf:lab` (`scripts/perf-lab.ts`) corre Lighthouse 13.8.0 con el Chromium de Playwright por el puerto de depuración (sin `chrome-launcher` directo): 3 corridas con caché fría por ruta, en móvil simulado y escritorio, con mediana y rango.
   - Queda fuera de `check` por duración y variabilidad. Los resultados van a `reports/perf/`, ignorado por git; el resumen del ticket, a la evidencia.
   - Biblioteca y R00 no se miden: responden 404 mientras no haya publicaciones.
   - **Laboratorio no es campo:** INP y Core Web Vitals reales quedan NA hasta publicar.
   - **Presupuesto de JS (D-S05-10):** hasta 200 KiB transferidos en páginas informativas.
     - Medido: 242 KiB antes de DEV-14, porque Zod entraba en todas las páginas medidas por importar una constante de `events.ts`.
     - Con la versión del esquema en `src/domain/analytics/version.ts`, sin Zod: 150 KiB.
     - El formulario (248 KiB) queda fuera de ese presupuesto: valida con Zod en el navegador.
7. **Pruebas humanas preparadas y no ejecutadas.** Están en `docs/qa/`: usuarios (QA-15), lector de pantalla (QA-11) y dispositivos (QA-07). Siguen como gates pendientes y no se marcan PASS.

## Consecuencias
- `npm run check` tarda más: suma 588 pruebas cross, alrededor de 8 minutos en esta máquina.
- Un cambio que introduzca un script, estilo o conexión de otro origen falla en las E2E por la CSP. Si se necesita uno, se agrega con su ADR.
- Lighthouse suma 65 paquetes de desarrollo. No llega al build: el escaneo de artefactos y `npm audit` lo controlan.
