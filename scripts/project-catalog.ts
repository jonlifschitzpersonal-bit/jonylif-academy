/**
 * Genera src/content/catalog.public.json a partir del catálogo PRIVADO (fuera del repo)
 * y de src/content/approvals.json. Proceso explícito y reproducible (DEV-03).
 * También genera el manifiesto PRIVADO de entrega protegida (src/server/delivery/manifest.json, DEV-11):
 * solo servidor, vacío mientras R00 no tenga aprobación de descarga.
 *
 *   npm run catalog:project            # escribe la proyección
 *   npm run catalog:project -- --check # no escribe; falla si el archivo versionado difiere
 *
 * Ruta del catálogo privado: PRIVATE_CATALOG_PATH o, por defecto, el paquete hermano.
 * El script nunca copia el catálogo privado ni imprime sus rutas físicas de archivos.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serializeDeliveryManifest } from "../src/domain/catalog/delivery.ts";
import { projectCatalog, serializePublicCatalog, ProjectionError } from "../src/domain/catalog/projection.ts";

const root = new URL("../", import.meta.url);
const defaultPrivate = fileURLToPath(
  new URL("../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/private/catalog.internal.json", root),
);
const privatePath = process.env.PRIVATE_CATALOG_PATH ?? defaultPrivate;
const approvalsPath = fileURLToPath(new URL("src/content/approvals.json", root));
const outPath = fileURLToPath(new URL("src/content/catalog.public.json", root));
const deliveryPath = fileURLToPath(new URL("src/server/delivery/manifest.json", root));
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
  const deliveryJson = serializeDeliveryManifest(result.delivery);
  const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8").replace(/\r\n/g, "\n") : "");

  console.log(`Publicados: ${result.catalog.resources.length} · Excluidos: ${result.excluded.length}`);
  for (const e of result.excluded) console.log(`  - ${e.id}: ${e.reasons.join("; ")}`);
  for (const w of result.warnings) console.warn(`  ! ${w}`);

  if (checkOnly) {
    if (read(outPath) !== json || read(deliveryPath) !== deliveryJson) {
      console.error("catalog.public.json o el manifiesto de entrega no coinciden con la proyección. Ejecutá npm run catalog:project.");
      process.exit(1);
    }
    console.log("catalog.public.json y el manifiesto de entrega coinciden con la proyección.");
  } else {
    writeFileSync(outPath, json);
    writeFileSync(deliveryPath, deliveryJson);
    console.log(`Escritos src/content/catalog.public.json y src/server/delivery/manifest.json (${result.delivery.deliveries.length} entrega/s)`);
  }
} catch (err) {
  const msg = err instanceof ProjectionError ? err.message : "Error inesperado al proyectar";
  console.error(`Proyección abortada (fail closed): ${msg}`);
  process.exit(1);
}
