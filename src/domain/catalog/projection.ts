import { deliveryManifestSchema, type Delivery, type DeliveryManifest } from "./delivery.ts";
import { privateCatalogSchema, type PrivateResource } from "./private-schema.ts";
import {
  RESOURCE_ID_RE,
  SHA256_RE,
  SLUG_RE,
  approvalsFileSchema,
  filesMatchApproval,
  publicCatalogSchema,
  type Approval,
  type PublicCatalog,
  type PublicResource,
} from "./schema.ts";

/**
 * Proyección pública del catálogo (DEV-03). Fail closed:
 * - un recurso solo se publica si TODAS las condiciones se cumplen;
 * - un problema de integridad (slug/id inválido o duplicado, path inseguro) aborta la proyección.
 * Los motivos de exclusión son diagnóstico local: nunca se escriben en la salida pública.
 */

export class ProjectionError extends Error {
  override name = "ProjectionError";
}

export type Exclusion = { id: string; reasons: string[] };
export type ProjectionResult = { catalog: PublicCatalog; delivery: DeliveryManifest; excluded: Exclusion[]; warnings: string[] };

/** Recursos cuya entrega completa va por el flujo protegido (DEV-11), nunca como descarga directa. */
const PROTECTED_DELIVERY = new Set(["R00"]);

const COVER_RE = /^covers\/[A-Za-z0-9_-]+\.(svg|png)$/;
const DOWNLOAD_RE = /^downloads\/([A-Za-z0-9_-][A-Za-z0-9._-]*)\.(zip|pdf|html)$/;

/** Rechaza absolutos, unidades de Windows, backslashes, `..`, codificaciones y bytes nulos. */
export function isSafeRelativePath(p: string): boolean {
  if (p.length === 0 || p.length > 200) return false;
  if (p.startsWith("/") || p.startsWith("~") || /^[A-Za-z]:/.test(p)) return false;
  if (p.includes("\\") || p.includes("\0") || p.includes("%")) return false;
  return !p.split("/").some((seg) => seg === ".." || seg === "." || seg === "");
}

function requiredText(r: PrivateResource): string[] {
  const missing: string[] = [];
  for (const key of ["description", "outcome", "requirements", "topic", "level"] as const) {
    if (!r[key] || r[key].trim() === "") missing.push(key);
  }
  return missing;
}

function eligibility(r: PrivateResource, approvals: Approval[]): { reasons: string[]; approval?: Approval } {
  const reasons: string[] = [];
  if (r.status !== "approved") reasons.push(`estado "${r.status}" (se requiere "approved")`);
  if (r.publishable !== true) reasons.push("publishable=false");
  if (!r.license || r.license.trim() === "") reasons.push("sin licencia");
  if ((r.release_gates_pending ?? []).length > 0) reasons.push(`${r.release_gates_pending!.length} gate(s) pendiente(s)`);
  const missing = requiredText(r);
  if (missing.length > 0) reasons.push(`metadatos incompletos: ${missing.join(", ")}`);

  const forId = approvals.filter((a) => a.id === r.id);
  const approval = forId.find((a) => a.version === r.version && a.scopes.includes("listing"));
  if (!approval) {
    reasons.push(
      forId.length > 0
        ? `sin aprobación de listado para la versión ${r.version}`
        : "sin aprobación humana para id+versión",
    );
  }
  if (approval?.scopes.includes("download") && !filesMatchApproval(assetFiles(r), approval.files)) {
    reasons.push("los archivos no coinciden con los aprobados (nombre o SHA-256): hace falta una aprobación nueva");
  }
  return approval ? { reasons, approval } : { reasons };
}

/**
 * Nombre simple y checksum de cada archivo del recurso, para compararlos con la aprobación de descarga (DEV-17).
 * Un path inseguro aborta la proyección aquí también (no basta con excluir el recurso).
 */
function assetFiles(r: PrivateResource): { file: string; sha256: string }[] {
  return (r.assets ?? []).map((asset) => {
    const match = isSafeRelativePath(asset.path) ? DOWNLOAD_RE.exec(asset.path) : null;
    if (!match) throw new ProjectionError(`${r.id}: archivo con path no permitido`);
    if (!asset.bytes || asset.bytes <= 0 || !asset.sha256 || !SHA256_RE.test(asset.sha256)) {
      throw new ProjectionError(`${r.id}: archivo sin tamaño o checksum válidos`);
    }
    return { file: `${match[1]}.${match[2]}`, sha256: asset.sha256 };
  });
}

function projectCover(r: PrivateResource): string | null {
  if (r.cover == null) return null;
  if (!isSafeRelativePath(r.cover) || !COVER_RE.test(r.cover)) {
    throw new ProjectionError(`${r.id}: portada con path no permitido`);
  }
  return `/${r.cover}`;
}

function projectDownloads(r: PrivateResource, approval: Approval): PublicResource["downloads"] {
  if (!approval.scopes.includes("download") || PROTECTED_DELIVERY.has(r.id)) return [];
  return (r.assets ?? []).map((asset) => {
    const match = isSafeRelativePath(asset.path) ? DOWNLOAD_RE.exec(asset.path) : null;
    if (!match) throw new ProjectionError(`${r.id}: archivo con path no permitido`);
    if (!asset.bytes || asset.bytes <= 0 || !asset.sha256 || !SHA256_RE.test(asset.sha256)) {
      throw new ProjectionError(`${r.id}: archivo sin tamaño o checksum válidos`);
    }
    const format = match[2] as "zip" | "pdf" | "html";
    const basename = `${match[1]}.${format}`;
    return { format, href: `/descargas/${r.slug}/${r.version}/${basename}`, bytes: asset.bytes, sha256: asset.sha256 };
  });
}

/**
 * Entrega protegida (DEV-11): R00 con aprobación `download` en su versión pasa al manifiesto PRIVADO de entrega,
 * nunca a las descargas públicas. Exige exactamente un PDF y un HTML con tamaño y checksum; si no, aborta.
 */
function projectDelivery(r: PrivateResource, approval: Approval): Delivery | null {
  if (!PROTECTED_DELIVERY.has(r.id) || !approval.scopes.includes("download")) return null;
  const files: Partial<Record<"pdf" | "html", Delivery["pdf"]>> = {};
  for (const asset of r.assets ?? []) {
    const match = isSafeRelativePath(asset.path) ? DOWNLOAD_RE.exec(asset.path) : null;
    if (!match) throw new ProjectionError(`${r.id}: archivo con path no permitido`);
    const format = match[2];
    if (format !== "pdf" && format !== "html") throw new ProjectionError(`${r.id}: la entrega protegida solo admite PDF y HTML`);
    if (files[format]) throw new ProjectionError(`${r.id}: más de un archivo ${format}`);
    if (!asset.bytes || asset.bytes <= 0 || !asset.sha256 || !SHA256_RE.test(asset.sha256)) {
      throw new ProjectionError(`${r.id}: archivo sin tamaño o checksum válidos`);
    }
    files[format] = { file: `${match[1]}.${format}`, bytes: asset.bytes, sha256: asset.sha256 };
  }
  if (!files.pdf || !files.html) throw new ProjectionError(`${r.id}: la entrega protegida requiere un PDF y un HTML`);
  return { id: "R00", version: r.version, pdf: files.pdf, html: files.html };
}

function projectTutorialUrl(r: PrivateResource): string | null {
  if (r.tutorial_url == null || r.tutorial_url === "") return null;
  let url: URL;
  try {
    url = new URL(r.tutorial_url);
  } catch {
    throw new ProjectionError(`${r.id}: tutorial_url inválida`);
  }
  if (url.protocol !== "https:") throw new ProjectionError(`${r.id}: tutorial_url debe ser https`);
  return url.toString();
}

export function projectCatalog(privateInput: unknown, approvalsInput: unknown): ProjectionResult {
  const parsedPrivate = privateCatalogSchema.safeParse(privateInput);
  if (!parsedPrivate.success) throw new ProjectionError("Catálogo privado con estructura inválida");
  const parsedApprovals = approvalsFileSchema.safeParse(approvalsInput);
  if (!parsedApprovals.success) throw new ProjectionError("Archivo de aprobaciones inválido");

  const resources = parsedPrivate.data.resources;
  const approvals = parsedApprovals.data.approvals;
  const warnings: string[] = [];

  // Integridad global: ids y slugs válidos y únicos en TODO el catálogo (incluidos borradores).
  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const r of resources) {
    if (!RESOURCE_ID_RE.test(r.id)) throw new ProjectionError(`Id de recurso inválido: "${r.id}"`);
    if (!SLUG_RE.test(r.slug)) throw new ProjectionError(`${r.id}: slug inválido`);
    if (ids.has(r.id)) throw new ProjectionError(`Id duplicado: ${r.id}`);
    if (slugs.has(r.slug)) throw new ProjectionError(`Slug duplicado: ${r.slug}`);
    ids.add(r.id);
    slugs.add(r.slug);
  }
  const approvalKeys = new Set<string>();
  for (const a of approvals) {
    const key = `${a.id}@${a.version}`;
    if (approvalKeys.has(key)) throw new ProjectionError(`Aprobación duplicada: ${key}`);
    approvalKeys.add(key);
    if (!ids.has(a.id)) warnings.push(`Aprobación para un recurso inexistente: ${a.id}`);
  }

  const excluded: Exclusion[] = [];
  const candidates: { r: PrivateResource; approval: Approval }[] = [];
  for (const r of resources) {
    const { reasons, approval } = eligibility(r, approvals);
    if (reasons.length > 0 || !approval) excluded.push({ id: r.id, reasons });
    else candidates.push({ r, approval });
  }

  const published = new Set(candidates.map((c) => c.r.id));
  const out: PublicResource[] = candidates.map(({ r, approval }) => ({
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description!,
    outcome: r.outcome!,
    requirements: r.requirements!,
    topic: r.topic!,
    level: r.level!,
    modules: r.modules ?? [],
    version: r.version,
    license: r.license!,
    tested_at: r.tested_at ?? null,
    tested_versions: r.tested_versions ?? [],
    tutorial_url: projectTutorialUrl(r),
    cover: projectCover(r),
    related: (r.related ?? []).filter((id) => id !== r.id && published.has(id)),
    downloads: projectDownloads(r, approval),
  }));

  const catalog = publicCatalogSchema.parse({ schema_version: 1, resources: out });
  const deliveries = candidates.map(({ r, approval }) => projectDelivery(r, approval)).filter((d): d is Delivery => d !== null);
  const delivery = deliveryManifestSchema.parse({ schema_version: 1, deliveries });
  return { catalog, delivery, excluded, warnings };
}

/** JSON estable (2 espacios, newline final) para que el archivo versionado sea reproducible. */
export function serializePublicCatalog(catalog: PublicCatalog): string {
  return `${JSON.stringify(catalog, null, 2)}\n`;
}
