import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { projectCatalog, serializePublicCatalog } from "@/domain/catalog/projection";
import { verifyPublicCatalog } from "@/domain/catalog/verify";
import { publicCatalog } from "@/content/public-catalog";
import committedApprovals from "@/content/approvals.json";
import committedCatalog from "@/content/catalog.public.json";
import { approvals } from "../fixtures/catalog.ts";

const privatePath =
  process.env.PRIVATE_CATALOG_PATH ??
  fileURLToPath(
    new URL("../../../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/private/catalog.internal.json", import.meta.url),
  );
const hasPrivate = existsSync(privatePath);

describe("PUB-01 · catálogo público versionado", () => {
  it("contiene exactamente cero recursos y coincide con la proyección inicial del handoff", () => {
    expect(committedCatalog).toEqual({ schema_version: 1, resources: [] });
    expect(publicCatalog.resources).toHaveLength(0);
  });

  it("no hay aprobaciones humanas registradas", () => {
    expect(committedApprovals.approvals).toEqual([]);
  });

  it.skipIf(!hasPrivate)("el catálogo privado real proyecta 0 publicados y 7 excluidos, igual al archivo versionado", () => {
    const priv = JSON.parse(readFileSync(privatePath, "utf8"));
    const result = projectCatalog(priv, committedApprovals);
    expect(result.catalog.resources).toHaveLength(0);
    expect(result.excluded.map((e) => e.id).sort()).toEqual(["R00", "R02", "R03", "R04", "R05", "R06", "R09"]);
    const committedText = readFileSync(fileURLToPath(new URL("../../src/content/catalog.public.json", import.meta.url)), "utf8");
    expect(serializePublicCatalog(result.catalog)).toBe(committedText.replace(/\r\n/g, "\n"));
  });
});

describe("verifyPublicCatalog (lo que corre el sitio y la CI)", () => {
  const resource = {
    id: "R90",
    slug: "kit-sintetico",
    title: "Kit",
    description: "d",
    outcome: "o",
    requirements: "r",
    topic: "t",
    level: "inicial",
    modules: [],
    version: "1.0.0",
    license: "CC BY-NC 4.0",
    tested_at: null,
    tested_versions: [],
    tutorial_url: null,
    cover: null,
    related: [],
    downloads: [],
  };

  it("acepta un recurso con aprobación de listado", () => {
    const cat = { schema_version: 1, resources: [resource] };
    expect(verifyPublicCatalog(cat, approvals([{ id: "R90", version: "1.0.0" }])).resources).toHaveLength(1);
  });

  it("rechaza un recurso sin aprobación (alguien editó el JSON a mano)", () => {
    expect(() => verifyPublicCatalog({ schema_version: 1, resources: [resource] }, approvals())).toThrow(/aprobación/);
  });

  it("rechaza campos fuera del allowlist", () => {
    const cat = { schema_version: 1, resources: [{ ...resource, status: "draft" }] };
    expect(() => verifyPublicCatalog(cat, approvals([{ id: "R90", version: "1.0.0" }]))).toThrow();
  });

  it("rechaza relacionados no publicados y descargas sin alcance", () => {
    const ok = approvals([{ id: "R90", version: "1.0.0" }]);
    expect(() => verifyPublicCatalog({ schema_version: 1, resources: [{ ...resource, related: ["R91"] }] }, ok)).toThrow();
    const dl = { format: "zip", href: "/descargas/kit-sintetico/1.0.0/a.zip", bytes: 1, sha256: "a".repeat(64) };
    expect(() => verifyPublicCatalog({ schema_version: 1, resources: [{ ...resource, downloads: [dl] }] }, ok)).toThrow(
      /descargas/,
    );
  });
});
