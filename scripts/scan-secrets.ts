/**
 * Escaneo de secretos y datos personales en los archivos versionados (DEV-14, QA-14; el remoto es público: ADR-0004).
 * Revisa `git ls-files` (más los archivos nuevos aún sin seguimiento que no ignora .gitignore) contra patrones de
 * credenciales conocidas y correos que no sean de dominios de ejemplo. Sin dependencias ni servicios externos.
 * Un resultado limpio no demuestra que no haya secretos: complementa la revisión humana y la del historial.
 * Uso: npm run check:secrets
 */
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { findSecrets } from "./lib/secret-scan.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const git = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
if (git.status !== 0) {
  console.error(`git ls-files falló: ${git.stderr}`);
  process.exit(2);
}
const files = git.stdout.split("\0").filter(Boolean);

let findings = 0;
let scanned = 0;
for (const file of files) {
  const full = `${root}${file}`;
  let size = 0;
  try {
    size = statSync(full).size;
  } catch {
    continue; // borrado en el árbol de trabajo
  }
  if (size > 5 * 1024 * 1024) continue;
  const buf = readFileSync(full);
  if (buf.includes(0)) continue; // binario (fuentes, imágenes)
  scanned++;
  for (const f of findSecrets(file, buf.toString("utf8"))) {
    findings++;
    // Nunca se imprime el valor encontrado: solo archivo, línea y tipo.
    console.error(`POSIBLE SECRETO ${f.kind}: ${file}:${f.line}`);
  }
}
console.log(`Archivos revisados: ${scanned} de ${files.length} versionados o nuevos`);
if (findings > 0) {
  console.error(`${findings} hallazgo(s). Revisar y, si es real, rotar la credencial: ya puede estar en el historial.`);
  process.exit(1);
}
console.log("Sin secretos ni correos reales detectados.");
