import { describe, expect, it } from "vitest";
import { ProjectionError, isSafeRelativePath, projectCatalog } from "@/domain/catalog/projection";
import { SYNTHETIC_PRIVATE_MARKER } from "../../scripts/lib/artifact-scan.ts";
import { approvals, approvedResource, draftResource, privateCatalog } from "../fixtures/catalog.ts";

const R90 = { id: "R90", version: "1.0.0" };

describe("PUB-02 · elegibilidad (fail closed)", () => {
  it("publica un recurso sintético aprobado con aprobación humana de id+versión", () => {
    const { catalog, excluded } = projectCatalog(privateCatalog([approvedResource()]), approvals([R90]));
    expect(catalog.resources.map((r) => r.id)).toEqual(["R90"]);
    expect(excluded).toEqual([]);
  });

  it.each([
    ["borrador", { status: "draft" }],
    ["estado desconocido", { status: "ready-ish" }],
    ["publishable=false", { publishable: false }],
    ["sin licencia", { license: null }],
    ["licencia vacía", { license: "  " }],
    ["gates pendientes", { release_gates_pending: ["learner_validation"] }],
    ["metadatos incompletos", { description: "" }],
  ])("excluye: %s", (_label, override) => {
    const { catalog, excluded } = projectCatalog(privateCatalog([approvedResource(override)]), approvals([R90]));
    expect(catalog.resources).toEqual([]);
    expect(excluded[0]?.id).toBe("R90");
  });

  it("excluye si no hay aprobación humana", () => {
    const { catalog, excluded } = projectCatalog(privateCatalog([approvedResource()]), approvals([]));
    expect(catalog.resources).toEqual([]);
    expect(excluded[0]?.reasons.join()).toMatch(/aprobación/);
  });

  it("excluye si la aprobación es de otra versión", () => {
    const { catalog, excluded } = projectCatalog(
      privateCatalog([approvedResource({ version: "1.1.0" })]),
      approvals([R90]),
    );
    expect(catalog.resources).toEqual([]);
    expect(excluded[0]?.reasons.join()).toMatch(/versión 1\.1\.0/);
  });

  it("excluye si la aprobación no incluye el alcance de listado", () => {
    const { catalog } = projectCatalog(privateCatalog([approvedResource()]), approvals([{ ...R90, scopes: ["download"] }]));
    expect(catalog.resources).toEqual([]);
  });

  it("rechaza un catálogo privado con estructura inválida o un archivo de aprobaciones inválido", () => {
    expect(() => projectCatalog({ resources: "x" }, approvals())).toThrow(ProjectionError);
    expect(() => projectCatalog(privateCatalog([]), { schema_version: 1, approvals: [{ id: "R90" }] })).toThrow(ProjectionError);
  });
});

describe("PUB-03 · allowlist de campos", () => {
  it("la salida no contiene campos internos ni el marcador sintético", () => {
    const { catalog } = projectCatalog(
      privateCatalog([approvedResource(), draftResource()]),
      approvals([{ ...R90, scopes: ["listing", "download"] }]),
    );
    const json = JSON.stringify(catalog);
    expect(json).not.toContain(SYNTHETIC_PRIVATE_MARKER);
    for (const key of ["qa", "route_proposed", "download_url", "assets", "release_gates_pending", "status", "publishable"]) {
      expect(json).not.toContain(`"${key}"`);
    }
    expect(json).not.toContain("downloads/R90");
    expect(json).not.toContain("borrador-sintetico");
  });
});

describe("PUB-04 · integridad, paths y descargas", () => {
  it.each([
    ["traversal en portada", { cover: "../private/x.svg" }],
    ["absoluto en portada", { cover: "/etc/passwd" }],
    ["unidad Windows en archivo", { assets: [{ path: "C:/privado/x.zip", bytes: 1, sha256: "a".repeat(64) }] }],
    ["backslash en archivo", { assets: [{ path: "downloads\\x.zip", bytes: 1, sha256: "a".repeat(64) }] }],
    ["traversal en archivo", { assets: [{ path: "downloads/../../catalog.internal.json", bytes: 1, sha256: "a".repeat(64) }] }],
    ["codificado en archivo", { assets: [{ path: "downloads/%2e%2e/x.zip", bytes: 1, sha256: "a".repeat(64) }] }],
    ["extensión no autorizada", { assets: [{ path: "downloads/x.exe", bytes: 1, sha256: "a".repeat(64) }] }],
    ["archivo sin checksum", { assets: [{ path: "downloads/x.zip", bytes: 1 }] }],
    ["tutorial no https", { tutorial_url: "http://example.com" }],
  ])("aborta la proyección ante %s", (_label, override) => {
    expect(() =>
      projectCatalog(privateCatalog([approvedResource(override)]), approvals([{ ...R90, scopes: ["listing", "download"] }])),
    ).toThrow(ProjectionError);
  });

  it("rechaza slugs duplicados aunque uno sea borrador", () => {
    expect(() =>
      projectCatalog(privateCatalog([approvedResource(), draftResource({ slug: "kit-sintetico" })]), approvals([R90])),
    ).toThrow(/Slug duplicado/);
  });

  it("rechaza ids duplicados, ids y slugs inválidos", () => {
    expect(() => projectCatalog(privateCatalog([approvedResource(), draftResource({ id: "R90" })]), approvals())).toThrow(
      /Id duplicado/,
    );
    expect(() => projectCatalog(privateCatalog([approvedResource({ id: "X1" })]), approvals())).toThrow(ProjectionError);
    expect(() => projectCatalog(privateCatalog([approvedResource({ slug: "Kit Malo" })]), approvals())).toThrow(ProjectionError);
  });

  it("filtra relacionados a recursos publicados", () => {
    const a = approvedResource({ related: ["R91", "R92", "R90"] });
    const b = approvedResource({ id: "R92", slug: "otro-kit", cover: "covers/R92.svg", related: ["R90"] });
    const { catalog } = projectCatalog(
      privateCatalog([a, b, draftResource()]),
      approvals([R90, { id: "R92", version: "1.0.0" }]),
    );
    expect(catalog.resources.find((r) => r.id === "R90")?.related).toEqual(["R92"]);
  });

  it("sin alcance de descarga no expone archivos", () => {
    const { catalog } = projectCatalog(privateCatalog([approvedResource()]), approvals([R90]));
    expect(catalog.resources[0]?.downloads).toEqual([]);
  });

  it("con alcance de descarga expone href público, tamaño y checksum (nunca el path privado)", () => {
    const { catalog } = projectCatalog(
      privateCatalog([approvedResource()]),
      approvals([{ ...R90, scopes: ["listing", "download"] }]),
    );
    expect(catalog.resources[0]?.downloads).toEqual([
      { format: "zip", href: "/descargas/kit-sintetico/1.0.0/R90_kit_sintetico_v1.0.0.zip", bytes: 1234, sha256: "a".repeat(64) },
    ]);
  });

  const R00_ASSETS = [
    { path: "downloads/roadmap.pdf", bytes: 10, sha256: "b".repeat(64) },
    { path: "downloads/roadmap.html", bytes: 20, sha256: "c".repeat(64) },
  ];
  const r00 = (over: Record<string, unknown> = {}) =>
    approvedResource({ id: "R00", slug: "roadmap", cover: "covers/R00.svg", assets: R00_ASSETS, ...over });

  it("R00 nunca tiene descarga directa: con alcance de descarga va al manifiesto PRIVADO de entrega (DEV-11)", () => {
    const { catalog, delivery } = projectCatalog(
      privateCatalog([r00()]),
      approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"] }]),
    );
    expect(catalog.resources[0]?.downloads).toEqual([]);
    expect(delivery).toEqual({
      schema_version: 1,
      deliveries: [
        {
          id: "R00",
          version: "1.0.0",
          pdf: { file: "roadmap.pdf", bytes: 10, sha256: "b".repeat(64) },
          html: { file: "roadmap.html", bytes: 20, sha256: "c".repeat(64) },
        },
      ],
    });
    // El manifiesto lleva solo el nombre del archivo, nunca la ruta privada.
    expect(JSON.stringify(delivery)).not.toContain("downloads/");
  });

  it("sin alcance de descarga, R00 en borrador u otros recursos: manifiesto de entrega vacío", () => {
    const listingOnly = projectCatalog(privateCatalog([r00()]), approvals([{ id: "R00", version: "1.0.0", scopes: ["listing"] }]));
    expect(listingOnly.delivery.deliveries).toEqual([]);
    const draft = projectCatalog(
      privateCatalog([r00({ status: "draft" })]),
      approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"] }]),
    );
    expect(draft.delivery.deliveries).toEqual([]);
    const kit = projectCatalog(privateCatalog([approvedResource()]), approvals([{ ...R90, scopes: ["listing", "download"] }]));
    expect(kit.delivery.deliveries).toEqual([]);
  });

  it.each([
    ["sin HTML", [R00_ASSETS[0]]],
    ["dos PDF", [R00_ASSETS[0], { ...R00_ASSETS[0], path: "downloads/otro.pdf" }, R00_ASSETS[1]]],
    ["un ZIP", [...R00_ASSETS, { path: "downloads/x.zip", bytes: 1, sha256: "d".repeat(64) }]],
    ["sin checksum", [R00_ASSETS[0], { path: "downloads/roadmap.html", bytes: 20 }]],
    ["traversal", [R00_ASSETS[0], { path: "downloads/../roadmap.html", bytes: 20, sha256: "c".repeat(64) }]],
  ])("la entrega protegida aborta si R00 aprobado tiene archivos inválidos: %s", (_n, assets) => {
    // La aprobación cubre exactamente esos archivos: lo que aborta es la forma de la entrega, no el checksum.
    const files = (assets as { path: string; sha256?: string }[])
      .filter((a) => a.sha256)
      .map((a) => ({ file: a.path.slice(a.path.lastIndexOf("/") + 1), sha256: a.sha256! }));
    expect(() =>
      projectCatalog(
        privateCatalog([r00({ assets })]),
        approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"], ...(files.length > 0 ? { files } : {}) }]),
      ),
    ).toThrow(ProjectionError);
  });

  it("una aprobación de descarga sin archivos, o un listado con archivos, es un archivo de aprobaciones inválido", () => {
    const base = { id: "R90", version: "1.0.0", approved_by: "x", approved_at: "2026-12-14" };
    const file = { file: "R90_kit_sintetico_v1.0.0.zip", sha256: "a".repeat(64) };
    const bad = [
      { ...base, scopes: ["listing", "download"] },
      { ...base, scopes: ["listing"], files: [file] },
      { ...base, scopes: ["listing", "download"], files: [file, file] },
      { ...base, scopes: ["listing", "download"], files: [{ ...file, file: "../x.zip" }] },
    ];
    for (const a of bad) {
      expect(() => projectCatalog(privateCatalog([approvedResource()]), { schema_version: 1, approvals: [a] })).toThrow(ProjectionError);
    }
  });

  it.each([
    ["checksum distinto", [{ file: "R90_kit_sintetico_v1.0.0.zip", sha256: "f".repeat(64) }]],
    ["nombre distinto", [{ file: "R90_otro.zip", sha256: "a".repeat(64) }]],
    [
      "un archivo de más aprobado",
      [
        { file: "R90_kit_sintetico_v1.0.0.zip", sha256: "a".repeat(64) },
        { file: "R90_extra.pdf", sha256: "e".repeat(64) },
      ],
    ],
  ])("si los archivos no coinciden con los aprobados (%s), el recurso no se publica", (_n, files) => {
    const { catalog, excluded } = projectCatalog(
      privateCatalog([approvedResource()]),
      approvals([{ ...R90, scopes: ["listing", "download"], files }]),
    );
    expect(catalog.resources).toEqual([]);
    expect(excluded[0]?.reasons.join()).toMatch(/no coinciden con los aprobados/);
  });

  it("si cambia el archivo de R00, la entrega protegida no se arma", () => {
    const { catalog, delivery, excluded } = projectCatalog(
      privateCatalog([r00({ assets: [R00_ASSETS[0], { ...R00_ASSETS[1], sha256: "d".repeat(64) }] })]),
      approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"] }]),
    );
    expect(catalog.resources).toEqual([]);
    expect(delivery.deliveries).toEqual([]);
    expect(excluded[0]?.id).toBe("R00");
  });

  it("retiro de versión: sin la aprobación, el recurso, sus descargas y sus relacionados desaparecen", () => {
    const b = approvedResource({ id: "R92", slug: "otro-kit", cover: "covers/R92.svg", related: ["R90"], assets: [] });
    const both = projectCatalog(
      privateCatalog([approvedResource(), b]),
      approvals([{ ...R90, scopes: ["listing", "download"] }, { id: "R92", version: "1.0.0" }]),
    );
    expect(both.catalog.resources.map((r) => r.id)).toEqual(["R90", "R92"]);
    const retired = projectCatalog(privateCatalog([approvedResource(), b]), approvals([{ id: "R92", version: "1.0.0" }]));
    expect(retired.catalog.resources.map((r) => r.id)).toEqual(["R92"]);
    expect(retired.catalog.resources[0]?.related).toEqual([]);
    expect(JSON.stringify(retired.catalog)).not.toContain("/descargas/kit-sintetico");
  });

  it("avisa de aprobaciones huérfanas y rechaza aprobaciones duplicadas", () => {
    const { warnings } = projectCatalog(privateCatalog([]), approvals([{ id: "R99", version: "1" }]));
    expect(warnings.join()).toMatch(/R99/);
    expect(() => projectCatalog(privateCatalog([]), approvals([R90, R90]))).toThrow(/duplicada/);
  });
});

describe("isSafeRelativePath", () => {
  it.each(["covers/R00.svg", "downloads/a_b-c.1.zip"])("acepta %s", (p) => expect(isSafeRelativePath(p)).toBe(true));
  it.each(["", "/abs", "~/x", "C:/x", "a\\b", "a/../b", "./a", "a//b", "a/%2e%2e/b", "a\0b"])("rechaza %j", (p) =>
    expect(isSafeRelativePath(p)).toBe(false),
  );
});
