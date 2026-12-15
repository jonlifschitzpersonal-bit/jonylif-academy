import type { SiteIndexing } from "@/domain/seo";
import { parseServerEnv } from "./env";

/** Configuración de indexación validada (falla cerrado si INDEXING_ENABLED no cumple sus requisitos). */
export function siteIndexing(): SiteIndexing {
  const env = parseServerEnv(process.env);
  return { indexing: env.INDEXING_ENABLED, origin: env.APP_ORIGIN };
}

/** Canonical absoluto solo con indexación aprobada (dominio real); sin ella no se inventa ninguna URL. */
export function canonical(path: `/${string}`): { alternates?: { canonical: string } } {
  return siteIndexing().indexing ? { alternates: { canonical: path } } : {};
}
