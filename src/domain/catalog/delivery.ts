import { z } from "../zod.ts";
import { APPROVED_FILE_RE, SHA256_RE, VERSION_RE, approvalsFileSchema, filesMatchApproval, publicCatalogSchema } from "./schema.ts";

/**
 * Manifiesto PRIVADO de entrega protegida (DEV-11, ADR-0013). Solo servidor: nunca se sirve ni entra al bundle
 * del cliente. Lo genera `npm run catalog:project` a partir del catálogo interno, únicamente para R00 aprobado
 * con alcance `download` en esa versión. Sin aprobación, `{"schema_version":1,"deliveries":[]}`.
 *
 * Cada archivo es un nombre simple (sin carpetas) con su tamaño y SHA-256: el servidor arma la ruta física con
 * id + versión + nombre del manifiesto, nunca con datos del pedido, y verifica tamaño y checksum antes de enviar.
 */

/** Nombre de archivo simple: sin separadores, sin `..`, sin codificaciones. */
export const DELIVERY_FILE_RE = APPROVED_FILE_RE;

const deliveryFileSchema = (ext: "pdf" | "html") =>
  z
    .object({
      file: z
        .string()
        .regex(DELIVERY_FILE_RE)
        .refine((f) => f.toLowerCase().endsWith(`.${ext}`) && !f.includes(".."), `debe ser un archivo .${ext}`),
      bytes: z.number().int().positive().max(25 * 1024 * 1024),
      sha256: z.string().regex(SHA256_RE),
    })
    .strict();

export const deliverySchema = z
  .object({
    id: z.literal("R00"),
    version: z.string().regex(VERSION_RE),
    pdf: deliveryFileSchema("pdf"),
    html: deliveryFileSchema("html"),
  })
  .strict();

export const deliveryManifestSchema = z
  .object({
    schema_version: z.literal(1),
    deliveries: z.array(deliverySchema).max(1),
  })
  .strict();

export type Delivery = z.infer<typeof deliverySchema>;
export type DeliveryManifest = z.infer<typeof deliveryManifestSchema>;
export type DeliveryFormat = "pdf" | "html";

export const EMPTY_DELIVERY_MANIFEST: DeliveryManifest = { schema_version: 1, deliveries: [] };

/**
 * Verificación al cargar (servidor y CI): cada entrega debe corresponder a un recurso PUBLICADO en la misma
 * versión y con aprobación `download` para esa versión, con los mismos archivos y checksums que se aprobaron (DEV-17).
 * Si no, falla (fail closed) y el build no avanza.
 */
export function verifyDeliveryManifest(input: unknown, publicInput: unknown, approvalsInput: unknown): DeliveryManifest {
  const manifest = deliveryManifestSchema.parse(input);
  const catalog = publicCatalogSchema.parse(publicInput);
  const approvals = approvalsFileSchema.parse(approvalsInput);
  for (const d of manifest.deliveries) {
    const published = catalog.resources.find((r) => r.id === d.id);
    if (!published || published.version !== d.version) {
      throw new Error(`Manifiesto de entrega: ${d.id}@${d.version} no está publicado en esa versión`);
    }
    const approval = approvals.approvals.find((a) => a.id === d.id && a.version === d.version);
    if (!approval || !approval.scopes.includes("download")) {
      throw new Error(`Manifiesto de entrega: ${d.id}@${d.version} no tiene aprobación de descarga`);
    }
    const files = [d.pdf, d.html].map((f) => ({ file: f.file, sha256: f.sha256 }));
    if (!filesMatchApproval(files, approval.files)) {
      throw new Error(`Manifiesto de entrega: ${d.id}@${d.version} tiene archivos distintos de los aprobados`);
    }
  }
  return manifest;
}

/** JSON estable para el archivo versionado. */
export function serializeDeliveryManifest(m: DeliveryManifest): string {
  return `${JSON.stringify(m, null, 2)}\n`;
}
