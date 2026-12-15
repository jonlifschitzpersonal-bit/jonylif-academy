import { type PublicResource, publicResourceSchema } from "@/domain/catalog/schema";
import { SYNTHETIC_PRIVATE_MARKER } from "../../scripts/lib/artifact-scan.ts";

/** Recursos SINTÉTICOS para pruebas. Nunca usar ni modificar el catálogo real para pasar tests. */

const SHA = "a".repeat(64);

export function approvedResource(overrides: Record<string, unknown> = {}) {
  return {
    id: "R90",
    slug: "kit-sintetico",
    title: "Kit sintético de prueba",
    version: "1.0.0",
    status: "approved",
    publishable: true,
    license: "CC BY-NC 4.0",
    description: "Descripción sintética.",
    outcome: "Resultado sintético.",
    requirements: "Sin requisitos.",
    topic: "Pruebas",
    level: "inicial",
    modules: ["M01"],
    related: [],
    tested_at: "2026-12-01",
    tested_versions: ["x"],
    tutorial_url: null,
    cover: "covers/R90.svg",
    assets: [{ path: "downloads/R90_kit_sintetico_v1.0.0.zip", bytes: 1234, sha256: SHA }],
    release_gates_pending: [],
    // Campos internos que NUNCA deben aparecer en la salida pública:
    qa: { notes: SYNTHETIC_PRIVATE_MARKER },
    route_proposed: `/privado/${SYNTHETIC_PRIVATE_MARKER}`,
    download_url: `file:///C:/privado/${SYNTHETIC_PRIVATE_MARKER}.zip`,
    ...overrides,
  };
}

export function draftResource(overrides: Record<string, unknown> = {}) {
  return approvedResource({
    id: "R91",
    slug: "borrador-sintetico",
    title: `Borrador ${SYNTHETIC_PRIVATE_MARKER}`,
    status: "draft",
    publishable: false,
    license: null,
    release_gates_pending: ["license_approval"],
    ...overrides,
  });
}

export function privateCatalog(resources: unknown[]) {
  return { schema_version: 1, collection_version: "test", visibility: "internal_review", resources, backlog: [] };
}

export function approvals(list: { id: string; version: string; scopes?: string[] }[] = []) {
  return {
    schema_version: 1,
    approvals: list.map((a) => ({
      id: a.id,
      version: a.version,
      scopes: a.scopes ?? ["listing"],
      approved_by: "propietario (sintético)",
      approved_at: "2026-12-14",
    })),
  };
}

/** Recurso ya proyectado (forma pública), sintético y validado con el esquema público. */
export function publicResource(overrides: Partial<PublicResource> = {}): PublicResource {
  return publicResourceSchema.parse({
    id: "R91",
    slug: "recurso-sintetico",
    title: "Recurso sintético",
    description: "Descripción sintética.",
    outcome: "Resultado sintético.",
    requirements: "Sin requisitos.",
    topic: "Agentes",
    level: "inicial",
    modules: [],
    version: "0.0.1",
    license: "Sintética",
    tested_at: null,
    tested_versions: [],
    tutorial_url: null,
    cover: null,
    related: [],
    downloads: [],
    ...overrides,
  });
}
