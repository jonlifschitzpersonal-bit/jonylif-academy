import { defineConfig, devices } from "@playwright/test";

/**
 * E2E y accesibilidad (DEV-04+).
 * - prod: contra el build real (`next start`), requiere `npm run build` previo.
 * - lab: laboratorio de componentes, que solo existe en `next dev`.
 * - capture: build real con la captación encendida contra PostgreSQL embebido desechable (DEV-09).
 * Chromium por defecto; Firefox, WebKit y emulación móvil en los proyectos `*-firefox`, `*-webkit` y `*-mobile-*`
 * (DEV-14). Safari comercial y dispositivos físicos no se automatizan: son pruebas manuales.
 */
const PROD_PORT = 3110;
const LAB_PORT = 3210;
const CAPTURE_PORT = 3120;
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const PROD = `http://127.0.0.1:${PROD_PORT}`;
const LAB = `http://127.0.0.1:${LAB_PORT}`;
const CAPTURE = `http://127.0.0.1:${CAPTURE_PORT}`;

/** Motores y emulaciones adicionales (DEV-14). `npm run test:e2e` corre solo Chromium; `test:e2e:cross`, estos. */
const CROSS = [
  { suffix: "firefox", device: "Desktop Firefox" },
  { suffix: "webkit", device: "Desktop Safari" },
  { suffix: "mobile-chromium", device: "Pixel 7" },
  { suffix: "mobile-webkit", device: "iPhone 15" },
] as const;
/**
 * La analítica del servidor no depende del motor y sus pruebas cuentan eventos por campaña de una lista cerrada:
 * corridas paralelas en varios motores sumarían en la misma base. Se prueban solo en Chromium.
 */
const CHROMIUM_ONLY = /analitica/;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/playwright",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  projects: [
    { name: "prod", testDir: "tests/e2e/prod", use: { baseURL: PROD } },
    { name: "lab", testDir: "tests/e2e/lab", use: { baseURL: LAB } },
    { name: "capture", testDir: "tests/e2e/capture", use: { baseURL: CAPTURE } },
    // DEV-14: los mismos recorridos en Firefox y WebKit de escritorio, y en emulación móvil. Emulación ≠ dispositivo:
    // WebKit de Playwright no es Safari comercial ni un iPhone físico (ADR-0016).
    ...CROSS.flatMap(({ suffix, device }) => [
      { name: `prod-${suffix}`, testDir: "tests/e2e/prod", use: { ...devices[device], baseURL: PROD } },
      { name: `capture-${suffix}`, testDir: "tests/e2e/capture", testIgnore: CHROMIUM_ONLY, use: { ...devices[device], baseURL: CAPTURE } },
      ...(suffix.startsWith("mobile")
        ? []
        : [{ name: `lab-${suffix}`, testDir: "tests/e2e/lab", use: { ...devices[device], baseURL: LAB } }]),
    ]),
  ],
  webServer: [
    {
      command: `node node_modules/next/dist/bin/next start -p ${PROD_PORT} -H 127.0.0.1`,
      url: `http://127.0.0.1:${PROD_PORT}/`,
      reuseExistingServer: false,
      timeout: 60_000,
      env,
    },
    {
      command: `node scripts/e2e-capture-server.ts ${CAPTURE_PORT}`,
      url: `http://127.0.0.1:${CAPTURE_PORT}/curso/claude-code/lista-de-espera`,
      reuseExistingServer: false,
      timeout: 120_000,
      env,
    },
    {
      command: `node node_modules/next/dist/bin/next dev -p ${LAB_PORT} -H 127.0.0.1`,
      url: `http://127.0.0.1:${LAB_PORT}/laboratorio`,
      reuseExistingServer: false,
      timeout: 180_000,
      env,
    },
  ],
});
