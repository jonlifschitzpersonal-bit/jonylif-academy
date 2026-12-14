/**
 * Genera src/content/catalog.public.json a partir del catálogo PRIVADO (fuera del repo)
 * y de src/content/approvals.json. Proceso explícito y reproducible (DEV-03).
 *
 *   npm run catalog:project            # escribe la proyección
 *   npm run catalog:project -- --check # no escribe; falla si el archivo versionado difiere
 *
 * Ruta del catálogo privado: PRIVATE_CATALOG_PATH o, por defecto, el paquete hermano.
 * El script nunca copia el catálogo privado ni imprime sus rutas físicas de archivos.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { projectCatalog, serializePublicCatalog, ProjectionError } from "../src/domain/catalog/projection.ts";

const root = new URL("../", import.meta.url);
const defaultPrivate = fileURLToPath(
  new URL("../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/private/catalog.internal.json", root),
);
const privatePath = process.env.PRIVATE_CATALOG_PATH ?? defaultPrivate;
const approvalsPath = fileURLToPath(new URL("src/content/approvals.json", root));
const outPath = fileURLToPath(new URL("src/content/catalog.public.json", root));
const checkOnly = process.argv.includes("--check");

if (!existsSync(privatePath)) {
  console.error("No se encontró el catálogo privado. Definí PRIVATE_CATALOG_PATH. No se generó nada.");
  process.exit(2);
}

try {
  const result = projectCatalog(
    JSON.parse(readFileSync(privatePath, "utf8")),
    JSON.parse(readFileSync(approvalsPath, "utf8")),
  );
  const json = serializePublicCatalog(result.catalog);

  console.log(`Publicados: ${result.catalog.resources.length} · Excluidos: ${result.excluded.length}`);
  for (const e of result.excluded) console.log(`  - ${e.id}: ${e.reasons.join("; ")}`);
  for (const w of result.warnings) console.warn(`  ! ${w}`);

  if (checkOnly) {
    const current = existsSync(outPath) ? readFileSync(outPath, "utf8").replace(/\r\n/g, "\n") : "";
    if (current !== json) {
      console.error("catalog.public.json no coincide con la proyección. Ejecutá npm run catalog:project.");
      process.exit(1);
    }
    console.log("catalog.public.json coincide con la proyección.");
  } else {
    writeFileSync(outPath, json);
    console.log("Escrito src/content/catalog.public.json");
  }
} catch (err) {
  const msg = err instanceof ProjectionError ? err.message : "Error inesperado al proyectar";
  console.error(`Proyección abortada (fail closed): ${msg}`);
  process.exit(1);
}
