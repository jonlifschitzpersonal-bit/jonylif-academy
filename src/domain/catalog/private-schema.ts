import { z } from "../zod.ts";

/**
 * Forma mínima del catálogo INTERNO S03 que necesita la proyección.
 * Solo lo importan projection.ts y los scripts locales; nunca el código del sitio
 * (lo comprueba check:artifacts). Permisivo con campos extra porque nunca se publica tal cual.
 */

export const privateAssetSchema = z.object({
  path: z.string(),
  bytes: z.number().int().nonnegative().optional(),
  sha256: z.string().optional(),
});

export const privateResourceSchema = z.looseObject({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  version: z.string(),
  status: z.string(),
  publishable: z.boolean(),
  license: z.string().nullable().optional(),
  description: z.string().optional(),
  outcome: z.string().optional(),
  requirements: z.string().optional(),
  topic: z.string().optional(),
  level: z.string().optional(),
  modules: z.array(z.string()).optional(),
  related: z.array(z.string()).optional(),
  tested_at: z.string().nullable().optional(),
  tested_versions: z.array(z.string()).optional(),
  tutorial_url: z.string().nullable().optional(),
  cover: z.string().nullable().optional(),
  assets: z.array(privateAssetSchema).optional(),
  release_gates_pending: z.array(z.string()).optional(),
});

export const privateCatalogSchema = z.looseObject({
  schema_version: z.literal(1),
  resources: z.array(privateResourceSchema),
});

export type PrivateResource = z.infer<typeof privateResourceSchema>;
export type PrivateCatalog = z.infer<typeof privateCatalogSchema>;
