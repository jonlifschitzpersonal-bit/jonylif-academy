import { defineConfig, devices } from "@playwright/test";

/**
 * E2E y accesibilidad (DEV-04+).
 * - prod: contra el build real (`next start`), requiere `npm run build` previo.
 * - lab: laboratorio de componentes, que solo existe en `next dev`.
 * Solo Chromium local; Safari, Firefox y dispositivos físicos quedan para DEV-14.
 */
const PROD_PORT = 3110;
const LAB_PORT = 3210;
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/playwright",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  projects: [
    { name: "prod", testDir: "tests/e2e/prod", use: { baseURL: `http://127.0.0.1:${PROD_PORT}` } },
    { name: "lab", testDir: "tests/e2e/lab", use: { baseURL: `http://127.0.0.1:${LAB_PORT}` } },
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
      command: `node node_modules/next/dist/bin/next dev -p ${LAB_PORT} -H 127.0.0.1`,
      url: `http://127.0.0.1:${LAB_PORT}/laboratorio`,
      reuseExistingServer: false,
      timeout: 180_000,
      env,
    },
  ],
});
