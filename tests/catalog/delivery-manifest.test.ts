import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { serializeDeliveryManifest, verifyDeliveryManifest } from "@/domain/catalog/delivery";
import committedManifest from "@/server/delivery/manifest.json";
import { ROADMAP_DELIVERY } from "@/server/delivery/manifest";
import { approvals } from "../fixtures/catalog.ts";

/** Manifiesto privado de entrega protegida (DEV-11, ADR-0013): lo que verifica el servidor al cargar. */
const published = (version = "1.0.0") => ({
  schema_version: 1,
  resources: [
    {
      id: "R00",
      slug: "roadmap",
      title: "Roadmap sintético",
      description: "d",
      outcome: "o",
      requirements: "r",
      topic: "t",
      level: "todos",
      modules: [],
      version,
      license: "CC BY-NC 4.0",
      tested_at: null,
      tested_versions: [],
      tutorial_url: null,
      cover: null,
      related: [],
      downloads: [],
    },
  ],
});
const entry = {
  id: "R00",
  version: "1.0.0",
  pdf: { file: "roadmap.pdf", bytes: 10, sha256: "b".repeat(64) },
  html: { file: "roadmap.html", bytes: 20, sha256: "c".repeat(64) },
};
const manifest = (deliveries: unknown[]) => ({ schema_version: 1, deliveries });

describe("manifiesto de entrega versionado", () => {
  it("hoy está vacío: R00 sigue en borrador y no hay entrega", () => {
    expect(committedManifest).toEqual({ schema_version: 1, deliveries: [] });
    expect(ROADMAP_DELIVERY).toBeNull();
    const text = readFileSync(fileURLToPath(new URL("../../src/server/delivery/manifest.json", import.meta.url)), "utf8");
    expect(serializeDeliveryManifest({ schema_version: 1, deliveries: [] })).toBe(text.replace(/\r\n/g, "\n"));
  });
});

describe("verifyDeliveryManifest (fail closed)", () => {
  const ok = approvals([{ id: "R00", version: "1.0.0", scopes: ["listing", "download"] }]);

  it("acepta una entrega publicada en la misma versión y con aprobación de descarga", () => {
    expect(verifyDeliveryManifest(manifest([entry]), published(), ok).deliveries).toHaveLength(1);
  });

  it("rechaza una entrega sin recurso publicado, de otra versión o sin aprobación de descarga", () => {
    expect(() => verifyDeliveryManifest(manifest([entry]), { schema_version: 1, resources: [] }, ok)).toThrow(/publicado/);
    expect(() => verifyDeliveryManifest(manifest([entry]), published("2.0.0"), ok)).toThrow(/publicado/);
    expect(() =>
      verifyDeliveryManifest(manifest([entry]), published(), approvals([{ id: "R00", version: "1.0.0", scopes: ["listing"] }])),
    ).toThrow(/descarga/);
  });

  it("rechaza una entrega cuyos archivos no son los aprobados (DEV-17)", () => {
    const otherSha = { ...entry, html: { ...entry.html, sha256: "d".repeat(64) } };
    expect(() => verifyDeliveryManifest(manifest([otherSha]), published(), ok)).toThrow(/distintos de los aprobados/);
    const otherName = { ...entry, pdf: { ...entry.pdf, file: "otro.pdf" } };
    expect(() => verifyDeliveryManifest(manifest([otherName]), published(), ok)).toThrow(/distintos de los aprobados/);
  });

  it.each([
    ["ruta en el nombre", { ...entry, pdf: { ...entry.pdf, file: "../secreto.pdf" } }],
    ["subcarpeta", { ...entry, html: { ...entry.html, file: "a/roadmap.html" } }],
    ["extensión cambiada", { ...entry, pdf: { ...entry.pdf, file: "roadmap.html" } }],
    ["checksum inválido", { ...entry, pdf: { ...entry.pdf, sha256: "x" } }],
    ["otro recurso", { ...entry, id: "R02" }],
    ["campo de más", { ...entry, path: "/srv/x" }],
  ])("rechaza un manifiesto con %s", (_n, bad) => {
    expect(() => verifyDeliveryManifest(manifest([bad]), published(), ok)).toThrow();
  });
});
