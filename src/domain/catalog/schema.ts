import { z } from "../zod.ts";

/**
 * Contratos PÚBLICOS del catálogo (DEV-03). Este módulo entra al bundle del sitio:
 * no debe describir la forma del catálogo interno (eso vive en private-schema.ts).
 *
 * - Approvals: confirmación humana por recurso + versión. Vive en el repo y empieza vacía.
 * - PublicCatalog: allowlist estricta (`.strict()`): cualquier campo no previsto es un error.
 */

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const RESOURCE_ID_RE = /^R\d{2}$/;
export const SHA256_RE = /^[a-f0-9]{64}$/;
export const VERSION_RE = /^[0-9A-Za-z][0-9A-Za-z.-]{0,31}$/;

// ---------- Aprobaciones humanas ----------

export const approvalScopeSchema = z.enum(["listing", "download"]);

/** Nombre simple de un archivo aprobado (sin carpetas, sin `..`, sin codificaciones). */
export const APPROVED_FILE_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;

/**
 * Archivo exacto que aprobó el propietario (DEV-17, ADR-0022): nombre y SHA-256. Si el archivo de esa versión cambia,
 * deja de coincidir y el recurso no se publica hasta que haya una aprobación nueva.
 */
export const approvedFileSchema = z
  .object({
    file: z.string().regex(APPROVED_FILE_RE).refine((f) => !f.includes(".."), "nombre de archivo inválido"),
    sha256: z.string().regex(SHA256_RE),
  })
  .strict();

export const approvalSchema = z
  .object({
    id: z.string().regex(RESOURCE_ID_RE),
    version: z.string().regex(VERSION_RE),
    scopes: z.array(approvalScopeSchema).min(1),
    /** Obligatorio con alcance `download` y prohibido sin él: la descarga se aprueba por archivo y checksum. */
    files: z.array(approvedFileSchema).min(1).optional(),
    approved_by: z.string().min(1),
    approved_at: z.iso.date(),
  })
  .strict()
  .superRefine((a, ctx) => {
    const download = a.scopes.includes("download");
    if (download && !a.files) {
      ctx.addIssue({ code: "custom", path: ["files"], message: "la aprobación de descarga lleva cada archivo con su SHA-256" });
    }
    if (!download && a.files) {
      ctx.addIssue({ code: "custom", path: ["files"], message: "solo una aprobación de descarga lleva archivos" });
    }
    if (a.files && new Set(a.files.map((f) => f.file)).size !== a.files.length) {
      ctx.addIssue({ code: "custom", path: ["files"], message: "archivo repetido" });
    }
  });

export type ApprovedFile = z.infer<typeof approvedFileSchema>;

/** ¿Coinciden exactamente (mismos nombres, mismos checksums, ninguno de más) con lo aprobado? */
export function filesMatchApproval(files: readonly ApprovedFile[], approved: readonly ApprovedFile[] | undefined): boolean {
  if (!approved || files.length !== approved.length) return false;
  return files.every((f) => approved.some((a) => a.file === f.file && a.sha256 === f.sha256));
}

export const approvalsFileSchema = z
  .object({
    schema_version: z.literal(1),
    approvals: z.array(approvalSchema),
  })
  .strict();

export type Approval = z.infer<typeof approvalSchema>;
export type ApprovalsFile = z.infer<typeof approvalsFileSchema>;

// ---------- Salida pública (allowlist) ----------

export const publicDownloadSchema = z
  .object({
    format: z.enum(["zip", "pdf", "html"]),
    href: z.string().regex(/^\/descargas\/[a-z0-9-]+\/[0-9A-Za-z.-]+\/[A-Za-z0-9._-]+$/),
    bytes: z.number().int().positive(),
    sha256: z.string().regex(SHA256_RE),
  })
  .strict();

export const publicResourceSchema = z
  .object({
    id: z.string().regex(RESOURCE_ID_RE),
    slug: z.string().regex(SLUG_RE),
    title: z.string().min(1),
    description: z.string(),
    outcome: z.string(),
    requirements: z.string(),
    topic: z.string(),
    level: z.string(),
    modules: z.array(z.string()),
    version: z.string().regex(VERSION_RE),
    license: z.string().min(1),
    tested_at: z.string().nullable(),
    tested_versions: z.array(z.string()),
    tutorial_url: z.url({ protocol: /^https$/ }).nullable(),
    cover: z.string().regex(/^\/covers\/[A-Za-z0-9_-]+\.(?:svg|png)$/).nullable(),
    related: z.array(z.string().regex(RESOURCE_ID_RE)),
    downloads: z.array(publicDownloadSchema),
  })
  .strict();

export const publicCatalogSchema = z
  .object({
    schema_version: z.literal(1),
    resources: z.array(publicResourceSchema),
  })
  .strict();

export type PublicResource = z.infer<typeof publicResourceSchema>;
export type PublicCatalog = z.infer<typeof publicCatalogSchema>;
