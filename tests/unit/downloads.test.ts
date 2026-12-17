import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { projectCatalog } from "@/domain/catalog/projection";
import type { PublicCatalog } from "@/domain/catalog/schema";
import { downloadsOpenFor, downloadsReady, findDownload, handleResourceDownload, type DownloadParams } from "@/server/downloads/http";
import { parseServerEnv } from "@/server/env";
import { approvals, approvedResource, draftResource, privateCatalog } from "../fixtures/catalog.ts";

/**
 * DEV-17 (ADR-0022): descarga directa de kits libres, de la proyección a la respuesta HTTP, con archivos SINTÉTICOS
 * en una carpeta temporal fuera de la app. Ningún archivo real de la biblioteca.
 */
const root = mkdtempSync(join(tmpdir(), "descargas-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const ZIP = "R90_kit_sintetico_v1.0.0.zip";
const KIT = Buffer.from("PK-sintetico-DEV17-no-es-un-kit-real");
const SHA = createHash("sha256").update(KIT).digest("hex");
const CANARY = "R91_borrador_sintetico_v1.0.0.zip";

function put(id: string, version: string, file: string, body: Buffer) {
  mkdirSync(join(root, id, version), { recursive: true });
  writeFileSync(join(root, id, version, file), body);
}
put("R90", "1.0.0", ZIP, KIT);
// Canario: un borrador con su archivo presente en la carpeta privada. Nunca debe poder descargarse.
put("R91", "1.0.0", CANARY, Buffer.from("canario-borrador"));

const kit = approvedResource({ assets: [{ path: `downloads/${ZIP}`, bytes: KIT.length, sha256: SHA }] });
const draft = draftResource({ assets: [{ path: `downloads/${CANARY}`, bytes: 16, sha256: "c".repeat(64) }] });
const approved = approvals([{ id: "R90", version: "1.0.0", scopes: ["listing", "download"], files: [{ file: ZIP, sha256: SHA }] }]);
const { catalog } = projectCatalog(privateCatalog([kit, draft]), approved);

const OPEN = { DOWNLOADS_ENABLED: "true", STORAGE_MODE: "filesystem", DELIVERY_FILES_DIR: root, APP_ORIGIN: "https://academia.test" };
const KIT_PARAMS: DownloadParams = { slug: "kit-sintetico", version: "1.0.0", file: ZIP };

function deps(env: Record<string, string> = OPEN, cat: PublicCatalog = catalog) {
  const log = vi.fn();
  return { log, deps: { env: () => parseServerEnv(env), catalog: cat, log } };
}

function get(params: DownloadParams, d = deps(), headers: Record<string, string> = {}) {
  const url = `https://academia.test/descargas/${params.slug}/${params.version}/${params.file}`;
  return handleResourceDownload(new Request(url, { headers }), params, d.deps);
}

describe("configuración (fail closed)", () => {
  it("DOWNLOADS_ENABLED exige STORAGE_MODE=filesystem con una carpeta absoluta", () => {
    expect(() => parseServerEnv({ DOWNLOADS_ENABLED: "true" })).toThrow(/DOWNLOADS_ENABLED/);
    expect(() => parseServerEnv({ DOWNLOADS_ENABLED: "true", STORAGE_MODE: "filesystem", DELIVERY_FILES_DIR: "rel/dir" })).toThrow();
    expect(downloadsOpenFor(parseServerEnv({}))).toBe(false);
    expect(downloadsOpenFor(parseServerEnv(OPEN))).toBe(true);
  });

  it("apagada por defecto: el archivo aprobado es 404 real", async () => {
    const res = await get(KIT_PARAMS, deps({ STORAGE_MODE: "filesystem", DELIVERY_FILES_DIR: root }));
    expect(res.status).toBe(404);
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("configuración inválida: 404 y un evento sin valores", async () => {
    const d = deps({ DOWNLOADS_ENABLED: "true" });
    expect((await get(KIT_PARAMS, d)).status).toBe(404);
    expect(d.log).toHaveBeenCalledWith("download.config_invalid");
  });
});

describe("RS-02 · solo el archivo aprobado, verificado", () => {
  it("entrega los bytes exactos con cabeceras de descarga privada", async () => {
    const d = deps();
    const res = await get(KIT_PARAMS, d);
    expect(res.status).toBe(200);
    const body = Buffer.from(await res.arrayBuffer());
    expect(createHash("sha256").update(body).digest("hex")).toBe(SHA);
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toContain(`attachment; filename="${ZIP}"`);
    expect(res.headers.get("content-length")).toBe(String(KIT.length));
    expect(res.headers.get("etag")).toBe(`"${SHA}"`);
    expect(res.headers.get("cache-control")).toBe("private, no-cache");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(d.log).toHaveBeenCalledWith("download.served", { id: "R90", version: "1.0.0", format: "zip" });
  });

  it("revalidación: con el mismo ETag responde 304 sin cuerpo", async () => {
    const res = await get(KIT_PARAMS, deps(), { "if-none-match": `"${SHA}"` });
    expect(res.status).toBe(304);
    expect(await res.text()).toBe("");
  });

  it.each<[string, DownloadParams]>([
    ["el borrador canario (aunque su archivo esté en la carpeta)", { slug: "borrador-sintetico", version: "1.0.0", file: CANARY }],
    ["otra versión", { ...KIT_PARAMS, version: "0.9.0" }],
    ["otro archivo de la misma versión", { ...KIT_PARAMS, file: "otro.zip" }],
    ["otro slug", { ...KIT_PARAMS, slug: "kit-inexistente" }],
    ["traversal en el nombre", { ...KIT_PARAMS, file: "../../R91/1.0.0/" + CANARY }],
    ["traversal codificado", { ...KIT_PARAMS, file: "..%2F..%2Fsecreto" }],
  ])("404 para %s", async (_n, params) => {
    const d = deps();
    const res = await get(params, d);
    expect(res.status).toBe(404);
    expect(d.log).not.toHaveBeenCalledWith("download.served", expect.anything());
  });

  it("archivo alterado (mismo tamaño) o ausente: 303 a la ficha con aviso, nunca bytes", async () => {
    const other = mkdtempSync(join(tmpdir(), "descargas-alterado-"));
    try {
      mkdirSync(join(other, "R90", "1.0.0"), { recursive: true });
      writeFileSync(join(other, "R90", "1.0.0", ZIP), Buffer.alloc(KIT.length, 0x41));
      for (const [dir, code] of [
        [other, "checksum"],
        [join(other, "no-existe"), "missing"],
      ] as const) {
        const d = deps({ ...OPEN, DELIVERY_FILES_DIR: dir });
        const res = await get(KIT_PARAMS, d);
        expect(res.status).toBe(303);
        expect(res.headers.get("location")).toBe("https://academia.test/recursos/kit-sintetico?descarga=error");
        expect(await res.text()).toBe("");
        expect(d.log).toHaveBeenCalledWith("download.file_error", { id: "R90", format: "zip", code });
      }
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });

  it("R00 nunca tiene descarga directa, aunque tenga aprobación de descarga", async () => {
    const r00 = approvedResource({
      id: "R00",
      slug: "roadmap",
      assets: [
        { path: "downloads/roadmap.pdf", bytes: 10, sha256: "b".repeat(64) },
        { path: "downloads/roadmap.html", bytes: 20, sha256: "c".repeat(64) },
      ],
    });
    const withR00 = projectCatalog(
      privateCatalog([r00]),
      approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"] }]),
    ).catalog;
    expect(withR00.resources[0]?.downloads).toEqual([]);
    expect((await get({ slug: "roadmap", version: "1.0.0", file: "roadmap.pdf" }, deps(OPEN, withR00))).status).toBe(404);
  });
});

describe("RS-03 · retiro de versión", () => {
  it("sin la aprobación, la misma URL pasa a 404 aunque el archivo siga en la carpeta", async () => {
    expect((await get(KIT_PARAMS)).status).toBe(200);
    const retired = projectCatalog(privateCatalog([kit, draft]), approvals([])).catalog;
    expect(findDownload(retired, KIT_PARAMS)).toBeNull();
    expect((await get(KIT_PARAMS, deps(OPEN, retired))).status).toBe(404);
  });
});

describe("ficha: la descarga se ofrece solo si se puede entregar", () => {
  const resource = catalog.resources[0]!;

  it("flag abierto y archivo con el tamaño aprobado: sí", async () => {
    expect(await downloadsReady(parseServerEnv(OPEN), resource)).toBe(true);
  });

  it("flag apagado, archivo ausente o de otro tamaño: no", async () => {
    expect(await downloadsReady(parseServerEnv({ STORAGE_MODE: "filesystem", DELIVERY_FILES_DIR: root }), resource)).toBe(false);
    expect(await downloadsReady(parseServerEnv({ ...OPEN, DELIVERY_FILES_DIR: join(root, "vacia") }), resource)).toBe(false);
    const bigger = { ...resource, downloads: resource.downloads.map((d) => ({ ...d, bytes: d.bytes + 1 })) };
    expect(await downloadsReady(parseServerEnv(OPEN), bigger)).toBe(false);
  });

  it("una carpeta dentro de la app nunca se usa", async () => {
    expect(await downloadsReady(parseServerEnv({ ...OPEN, DELIVERY_FILES_DIR: process.cwd() }), resource)).toBe(false);
  });
});
