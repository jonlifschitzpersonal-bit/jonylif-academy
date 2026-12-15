import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Pruebas de integración con PostgreSQL desechable (DEV-08). `npm run test:db`. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/db/**/*.test.ts"],
    environment: "node",
    globalSetup: ["tests/db/global-setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
