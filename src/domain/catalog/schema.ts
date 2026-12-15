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

export const approvalSchema = z
  .object({
    id: z.string().regex(RESOURCE_ID_RE),
    version: z.string().regex(VERSION_RE),
    scopes: z.array(approvalScopeSchema).min(1),
    approved_by: z.string().min(1),
    approved_at: z.iso.date(),
  })
  .strict();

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
