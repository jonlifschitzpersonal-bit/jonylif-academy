import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  LAB_MARKER,
  STATIC_FORBIDDEN,
  SYNTHETIC_PRIVATE_MARKER,
  markersFromPrivateCatalog,
  scanArtifacts,
} from "../../scripts/lib/artifact-scan.ts";

const dirs: string[] = [];
function tempBuild() {
  const dir = mkdtempSync(join(tmpdir(), "jla-scan-"));
  dirs.push(dir);
  mkdirSync(join(dir, "static"), { recursive: true });
  mkdirSync(join(dir, "cache"), { recursive: true });
  writeFileSync(join(dir, "static", "app.js"), "console.log('ok')");
  return dir;
}
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

describe("PUB-05 · el escáner de artefactos no es vacuo", () => {
  it("un build limpio no tiene hallazgos", () => {
    const dir = tempBuild();
    expect(scanArtifacts([dir], STATIC_FORBIDDEN, dir).findings).toEqual([]);
  });

  it("detecta el marcador sintético plantado en un chunk", () => {
    const dir = tempBuild();
    writeFileSync(join(dir, "static", "chunk.js"), `var x="${SYNTHETIC_PRIVATE_MARKER}"`);
    const { findings } = scanArtifacts([dir], STATIC_FORBIDDEN, dir);
    expect(findings).toContainEqual(expect.objectContaining({ file: "static/chunk.js", kind: "marker" }));
  });

  it("detecta archivos ZIP o PDF en artefactos", () => {
    const dir = tempBuild();
    writeFileSync(join(dir, "static", "kit.zip"), "PK");
    expect(scanArtifacts([dir], [], dir).findings).toContainEqual(expect.objectContaining({ kind: "extension" }));
  });

  it("ignora la caché del build", () => {
    const dir = tempBuild();
    writeFileSync(join(dir, "cache", "x.txt"), SYNTHETIC_PRIVATE_MARKER);
    expect(scanArtifacts([dir], STATIC_FORBIDDEN, dir).findings).toEqual([]);
  });

  it("ignora `dev` solo en el primer nivel (salida de next dev), no en rutas anidadas", () => {
    const dir = tempBuild();
    mkdirSync(join(dir, "dev"), { recursive: true });
    mkdirSync(join(dir, "server", "app", "dev"), { recursive: true });
    writeFileSync(join(dir, "dev", "lab.js"), LAB_MARKER);
    writeFileSync(join(dir, "server", "app", "dev", "page.js"), LAB_MARKER);
    const { findings } = scanArtifacts([dir], STATIC_FORBIDDEN, dir);
    expect(findings.map((f) => f.file)).toEqual(["server/app/dev/page.js"]);
  });

  it("deriva marcadores de recursos no publicados, sin incluir slugs que son rutas previstas", () => {
    const markers = markersFromPrivateCatalog(
      [
        { id: "R00", slug: "roadmap", title: "El roadmap sintético largo", assets: [{ path: "downloads/r.pdf", sha256: "c".repeat(64) }] },
        { id: "R02", slug: "kit-publicado", title: "Kit publicado y aprobado" },
      ],
      new Set(["R02"]),
    );
    expect(markers).toEqual(["El roadmap sintético largo", "r.pdf", "c".repeat(64)]);
  });
});
