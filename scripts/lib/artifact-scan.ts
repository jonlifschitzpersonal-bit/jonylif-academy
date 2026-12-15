import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Marcador sintético: aparece SOLO en fixtures de prueba. Si llega a un artefacto, hay una fuga. */
export const SYNTHETIC_PRIVATE_MARKER = "SINTETICO-PRIVADO-7F3A-NO-PUBLICAR";

/** Marcador del laboratorio local de componentes (src/app/laboratorio/page.dev.tsx). */
export const LAB_MARKER = "LAB-LOCAL-NO-PUBLICAR-4C1D";

/** Cadenas que solo existen en el catálogo interno o en el paquete de referencias. */
/** Marcador de los archivos sintéticos de entrega (tests/fixtures/delivery, DEV-11). */
export const DELIVERY_FIXTURE_MARKER = "FIXTURE-ENTREGA-R00-NO-PUBLICAR";

export const STATIC_FORBIDDEN = [
  SYNTHETIC_PRIVATE_MARKER,
  LAB_MARKER,
  DELIVERY_FIXTURE_MARKER,
  "catalog.internal",
  "release_gates_pending",
  "internal_review",
  "prototipo_final",
  "S04_P05_handoff",
];

/** Extensiones que no pueden existir en artefactos públicos mientras no haya recursos aprobados. */
export const FORBIDDEN_EXTENSIONS = [".zip", ".pdf"];

/**
 * Slugs de borradores que coinciden con rutas públicas previstas (no son una fuga por sí mismos).
 * `roadmap` es la ruta /recursos/roadmap del handoff; su título y archivos siguen siendo marcadores.
 */
export const ROUTE_SLUG_ALLOWLIST = new Set(["roadmap"]);

type MinimalResource = {
  id: string;
  slug: string;
  title?: string;
  description?: string;
  outcome?: string;
  assets?: { path: string; sha256?: string }[];
};

/** Marcadores derivados de los recursos NO publicados del catálogo privado. */
export function markersFromPrivateCatalog(resources: MinimalResource[], publishedIds: Set<string>): string[] {
  const markers: string[] = [];
  for (const r of resources) {
    if (publishedIds.has(r.id)) continue;
    if (!ROUTE_SLUG_ALLOWLIST.has(r.slug)) markers.push(r.slug);
    for (const text of [r.title, r.description, r.outcome]) if (text && text.length >= 12) markers.push(text);
    for (const a of r.assets ?? []) {
      const base = a.path.split("/").pop();
      if (base) markers.push(base);
      if (a.sha256) markers.push(a.sha256);
    }
  }
  return [...new Set(markers)];
}

/** Todos los archivos bajo `dir` (vacío si no existe). */
export function listFiles(dir: string): string[] {
  return existsSync(dir) && statSync(dir).isDirectory() ? [...walk(dir, new Set())] : [];
}

export type Finding = { file: string; kind: "marker" | "extension"; detail: string };

/** `skipTop` solo se aplica a los subdirectorios del primer nivel. */
function* walk(dir: string, skipTop: Set<string>): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!skipTop.has(entry.name)) yield* walk(full, new Set());
    } else if (entry.isFile()) {
      yield full;
    }
  }
}

/** Recorre los directorios y reporta archivos con extensiones prohibidas o que contienen algún marcador. */
export function scanArtifacts(dirs: string[], markers: string[], base: string): { files: number; findings: Finding[] } {
  const findings: Finding[] = [];
  const needles = markers.filter((m) => m.length > 0).map((m) => ({ m, buf: Buffer.from(m, "utf8") }));
  let files = 0;
  for (const dir of dirs) {
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    // `cache` y `dev` (salida de `next dev`, que incluye el laboratorio) no forman parte del build desplegable.
    for (const file of walk(dir, new Set(["cache", "dev"]))) {
      files++;
      const rel = relative(base, file).replaceAll("\\", "/");
      const lower = file.toLowerCase();
      for (const ext of FORBIDDEN_EXTENSIONS) {
        if (lower.endsWith(ext)) findings.push({ file: rel, kind: "extension", detail: ext });
      }
      const content = readFileSync(file);
      for (const { m, buf } of needles) {
        if (content.includes(buf)) findings.push({ file: rel, kind: "marker", detail: m.slice(0, 40) });
      }
    }
  }
  return { files, findings };
}
