import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // DEV-03: el sitio solo puede leer la proyección pública, nunca el catálogo interno ni el paquete privado.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "zod", message: "Importar z desde src/domain/zod.ts (modo jitless por la política de contenido, ADR-0016)." }],
          patterns: [
            { group: ["**/jonylif-academy/**", "**/catalog.internal*", "**/private/**"], message: "Material privado: usar @/content/public-catalog." },
            { group: ["**/scripts/**", "**/tests/**"], message: "El código del sitio no importa scripts ni pruebas." },
          ],
        },
      ],
    },
  },
  {
    // La proyección y la forma del catálogo interno son solo para scripts locales.
    files: ["src/app/**/*.{ts,tsx}", "src/components/**/*.{ts,tsx}", "src/content/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "zod", message: "Importar z desde src/domain/zod.ts (modo jitless por la política de contenido, ADR-0016)." }],
          patterns: [
            { group: ["**/jonylif-academy/**", "**/catalog.internal*", "**/private/**"], message: "Material privado: usar @/content/public-catalog." },
            { group: ["**/scripts/**", "**/tests/**"], message: "El código del sitio no importa scripts ni pruebas." },
            { group: ["**/domain/catalog/projection*", "**/domain/catalog/private-schema*"], message: "Solo scripts locales: el sitio usa @/content/public-catalog." },
          ],
        },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "release/**", "next-env.d.ts"]),
]);
