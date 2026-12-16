/**
 * Arma la release desplegable (DEV-15, ADR-0018) a partir de un build `standalone`:
 *   NEXT_OUTPUT=standalone npm run build && npm run package:release
 * Copia SOLO lo permitido a `release/<commit>/` y escribe `manifest.json` con commit, Node, arquitectura y SHA-256
 * de cada archivo. No confía en el rastreo de Next (la ruta de la guía lo hace abarcar todo el proyecto): lo que no
 * está en la lista queda afuera y se informa. Falla si aparece un `.env`, un mapa de fuente, un ZIP o PDF, o un
 * marcador de material privado. No transfiere ni despliega nada.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { STATIC_FORBIDDEN, listFiles, markersFromPrivateCatalog, scanArtifacts } from "./lib/artifact-scan.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const standalone = join(root, ".next", "standalone");
if (!existsSync(join(standalone, "server.js"))) {
  console.error("No hay build standalone: ejecutá NEXT_OUTPUT=standalone npm run build.");
  process.exit(2);
}

const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const dirty = execFileSync("git", ["status", "--porcelain", "--untracked-files=no"], { cwd: root, encoding: "utf8" }).trim();
const out = resolve(root, process.env.RELEASE_DIR ?? join("release", commit.slice(0, 12)));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** Del árbol standalone, solo estas entradas de primer nivel. */
const STANDALONE_TOP = new Set(["server.js", "package.json", ".next", "node_modules"]);
const skipped: string[] = [];
for (const entry of readdirSync(standalone)) {
  if (!STANDALONE_TOP.has(entry)) {
    skipped.push(entry);
    continue;
  }
  cpSync(join(standalone, entry), join(out, entry), {
    recursive: true,
    // Turbopack enlaza paquetes externos con symlinks: en la release van como archivos reales.
    dereference: true,
    // Caché de build y mapas de fuente nunca entran.
    filter: (src) => !/[\\/]\.next[\\/]cache([\\/]|$)/.test(src) && !src.endsWith(".map"),
  });
}
cpSync(join(root, ".next", "static"), join(out, ".next", "static"), { recursive: true, filter: (src) => !src.endsWith(".map") });
cpSync(join(root, "public"), join(out, "public"), { recursive: true });

/** Procesos del servidor fuera de Next (timers en staging): sus archivos exactos, siguiendo los imports relativos. */
const WORKERS = [
  "scripts/outbox-worker.ts",
  "scripts/ops-status.ts",
  "scripts/analytics-retention.ts",
  "scripts/db-backup.ts",
];
const workerFiles = new Set<string>();
const workerPackages = new Set<string>();
function follow(file: string) {
  if (workerFiles.has(file)) return;
  workerFiles.add(file);
  const src = readFileSync(join(root, file), "utf8");
  for (const m of src.matchAll(/(?:import|export)[^"';]*?from\s+["']([^"']+)["']|import\(["']([^"']+)["']\)/g)) {
    const spec = m[1] ?? m[2]!;
    if (spec.startsWith("@/")) throw new Error(`${file}: los procesos del servidor no pueden usar el alias @/ (${spec})`);
    if (spec.startsWith(".")) follow(relative(root, resolve(root, dirname(file), spec)).replaceAll("\\", "/"));
    else if (!spec.startsWith("node:")) workerPackages.add(packageName(spec));
  }
}
function packageName(spec: string): string {
  const parts = spec.split("/");
  return spec.startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0]!;
}
WORKERS.forEach(follow);
for (const f of workerFiles) {
  mkdirSync(dirname(join(out, f)), { recursive: true });
  cpSync(join(root, f), join(out, f));
}
/**
 * Paquetes que usan los procesos: Next solo traza lo que usa la web (p. ej. zod queda dentro del bundle y no en
 * node_modules). Se copia lo que falte, con sus dependencias de producción, y el armado falla si algo no está.
 */
function addPackage(name: string) {
  const dest = join(out, "node_modules", name);
  if (existsSync(join(dest, "package.json"))) return;
  const from = join(root, "node_modules", name);
  if (!existsSync(join(from, "package.json"))) throw new Error(`Falta el paquete ${name} que usan los procesos del servidor`);
  cpSync(from, dest, { recursive: true, filter: (src) => !src.endsWith(".map") });
  const pkg = JSON.parse(readFileSync(join(from, "package.json"), "utf8")) as { dependencies?: Record<string, string> };
  Object.keys(pkg.dependencies ?? {}).forEach(addPackage);
}
workerPackages.forEach(addPackage);
console.log(`Procesos del servidor: ${workerFiles.size} archivos; paquetes: ${[...workerPackages].sort().join(", ")}`);

// Controles sobre la release armada.
const files = listFiles(out).map((f) => relative(out, f).replaceAll("\\", "/"));
const problems = files.filter((f) => /(^|\/)\.env/.test(f) || f.endsWith(".map"));
const markers = [...STATIC_FORBIDDEN];
const privatePath =
  process.env.PRIVATE_CATALOG_PATH ??
  join(root, "..", "jonylif-academy", "04_diseno_ux_ui", "S04_P05_handoff_v0.1.0", "private", "catalog.internal.json");
if (existsSync(privatePath)) {
  const published = new Set(
    (JSON.parse(readFileSync(join(root, "src", "content", "catalog.public.json"), "utf8")).resources as { id: string }[]).map((r) => r.id),
  );
  markers.push(...markersFromPrivateCatalog(JSON.parse(readFileSync(privatePath, "utf8")).resources ?? [], published));
}
// Lo que atiende la web (bundle, estáticos, dependencias y server.js): todos los marcadores, también los del catálogo
// privado. Los procesos del servidor no se sirven por HTTP y son copias exactas de archivos ya versionados (el repo
// es público, ADR-0004): se exige que coincidan byte a byte con git y se revisan con los marcadores estáticos. Ej.:
// la plantilla del correo de entrega de R00 nombra el recurso, y eso no es material privado nuevo.
const scan = scanArtifacts(["server.js", "package.json", ".next", "public", "node_modules"].map((d) => join(out, d)), markers, out);
for (const top of ["server.js", "package.json"]) {
  const content = readFileSync(join(out, top), "utf8");
  for (const m of markers) if (m && content.includes(m)) scan.findings.push({ file: top, kind: "marker", detail: m.slice(0, 40) });
}
const workerScan = scanArtifacts([join(out, "scripts"), join(out, "src")], STATIC_FORBIDDEN, out);
scan.findings.push(...workerScan.findings);
for (const f of workerFiles) {
  const versioned = execFileSync("git", ["show", `HEAD:${f}`], { cwd: root });
  if (!versioned.equals(readFileSync(join(out, f)))) problems.push(`${f} (distinto de lo versionado en ${commit.slice(0, 12)}: commitear antes de armar)`);
}
if (problems.length > 0 || scan.findings.length > 0) {
  for (const p of problems) console.error(`PROHIBIDO en la release: ${p}`);
  for (const f of scan.findings) console.error(`FUGA ${f.kind}: ${f.file} -> ${f.detail}`);
  rmSync(out, { recursive: true, force: true });
  process.exit(1);
}

const sha = (f: string) => createHash("sha256").update(readFileSync(join(out, f))).digest("hex");
const manifest = {
  schema_version: 1,
  commit,
  worktree_clean: dirty === "",
  built_at: new Date().toISOString(),
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  next: JSON.parse(readFileSync(join(root, "node_modules", "next", "package.json"), "utf8")).version as string,
  target: process.env.RELEASE_TARGET ?? "local",
  // Lo único que se fija al construir (next.config.ts): los eventos del navegador. El resto se lee al arrancar.
  build_env: { ANALYTICS_ENABLED: process.env.ANALYTICS_ENABLED ?? "false" },
  start: "node server.js (HOSTNAME=127.0.0.1, PORT)",
  workers: WORKERS,
  files: files.sort().map((f) => ({ path: f, bytes: statSync(join(out, f)).size, sha256: sha(f) })),
};
writeFileSync(join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

const bytes = manifest.files.reduce((n, f) => n + f.bytes, 0);
console.log(`Release ${commit.slice(0, 12)} en ${relative(root, out)}: ${files.length} archivos, ${(bytes / 1048576).toFixed(1)} MiB`);
console.log(`Marcadores revisados: ${markers.length}. Sin .env, mapas de fuente, ZIP/PDF ni material privado.`);
if (skipped.length > 0) {
  // public/ y los archivos de los procesos se copian aparte, desde el proyecto; el resto no entra.
  console.log(`No tomado del rastreo de Next: ${skipped.sort().join(", ")}`);
}
if (!manifest.worktree_clean) console.warn("ATENCIÓN: hay cambios sin commitear; esta release no corresponde exactamente al commit.");
