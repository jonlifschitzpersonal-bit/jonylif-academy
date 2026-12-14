/**
 * Revisa los artefactos del build (.next, sin cache) y public/ buscando material privado (DEV-03, PUB-03/05).
 * Requiere `npm run build` previo. Si el catálogo privado está disponible (local), agrega como
 * marcadores los títulos, slugs, archivos y checksums de todo recurso no publicado.
 * En CI no hay catálogo privado: se usan los marcadores estáticos y sintéticos.
 * Un escaneo de cadenas no demuestra por sí solo que una fuga sea imposible.
 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { STATIC_FORBIDDEN, markersFromPrivateCatalog, scanArtifacts } from "./lib/artifact-scan.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const nextDir = fileURLToPath(new URL("../.next", import.meta.url));
const publicDir = fileURLToPath(new URL("../public", import.meta.url));
const privatePath =
  process.env.PRIVATE_CATALOG_PATH ??
  fileURLToPath(
    new URL("../../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/private/catalog.internal.json", import.meta.url),
  );

if (!existsSync(nextDir)) {
  console.error("No existe .next: ejecutá npm run build antes de revisar artefactos.");
  process.exit(2);
}

const publicCatalog = JSON.parse(
  readFileSync(fileURLToPath(new URL("../src/content/catalog.public.json", import.meta.url)), "utf8"),
) as { resources: { id: string }[] };
const publishedIds = new Set(publicCatalog.resources.map((r) => r.id));

const markers = [...STATIC_FORBIDDEN];
if (existsSync(privatePath)) {
  const priv = JSON.parse(readFileSync(privatePath, "utf8"));
  const derived = markersFromPrivateCatalog(priv.resources ?? [], publishedIds);
  markers.push(...derived);
  console.log(`Catálogo privado disponible: ${derived.length} marcadores de recursos no publicados.`);
} else {
  console.log("Catálogo privado no disponible (esperable en CI): solo marcadores estáticos y sintéticos.");
}

const { files, findings } = scanArtifacts([nextDir, publicDir], markers, root);
console.log(`Archivos revisados: ${files} en .next/ (sin cache) y public/ · Marcadores: ${markers.length}`);
if (findings.length > 0) {
  for (const f of findings) console.error(`FUGA ${f.kind}: ${f.file} -> ${f.detail}`);
  process.exit(1);
}
console.log("Sin material privado detectado en los artefactos.");
