import {
  approvalsFileSchema,
  filesMatchApproval,
  publicCatalogSchema,
  type ApprovalsFile,
  type PublicCatalog,
} from "./schema.ts";

/**
 * Verificación del catálogo público versionado contra las aprobaciones (no necesita el catálogo privado).
 * La usan el sitio al cargar y la CI: si falla, no se publica nada.
 */
export function verifyPublicCatalog(publicInput: unknown, approvalsInput: unknown): PublicCatalog {
  const catalog = publicCatalogSchema.parse(publicInput);
  const approvals: ApprovalsFile = approvalsFileSchema.parse(approvalsInput);

  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const r of catalog.resources) {
    if (ids.has(r.id) || slugs.has(r.slug)) throw new Error(`Catálogo público: id o slug duplicado (${r.id})`);
    ids.add(r.id);
    slugs.add(r.slug);

    const approval = approvals.approvals.find((a) => a.id === r.id && a.version === r.version);
    if (!approval || !approval.scopes.includes("listing")) {
      throw new Error(`Catálogo público: ${r.id}@${r.version} no tiene aprobación de listado`);
    }
    if (r.downloads.length > 0 && (!approval.scopes.includes("download") || r.id === "R00")) {
      throw new Error(`Catálogo público: ${r.id} expone descargas sin aprobación`);
    }
    const files = r.downloads.map((d) => ({ file: d.href.slice(d.href.lastIndexOf("/") + 1), sha256: d.sha256 }));
    if (r.downloads.length > 0 && !filesMatchApproval(files, approval.files)) {
      throw new Error(`Catálogo público: ${r.id}@${r.version} expone archivos distintos de los aprobados`);
    }
  }
  for (const r of catalog.resources) {
    if (r.related.some((id) => !ids.has(id))) throw new Error(`Catálogo público: ${r.id} relaciona recursos no publicados`);
  }
  return catalog;
}
