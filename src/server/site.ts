import type { SiteIndexing } from "@/domain/seo";
import { parseServerEnv } from "./env";

/** Configuración de indexación validada (falla cerrado si INDEXING_ENABLED no cumple sus requisitos). */
export function siteIndexing(): SiteIndexing {
  const env = parseServerEnv(process.env);
  return { indexing: env.INDEXING_ENABLED, origin: env.APP_ORIGIN };
}

/**
 * Para el proxy, al arrancar: si la configuración no valida, se trata como sin indexación (falla cerrado: noindex).
 * La indexación se decide en el servidor, no al armar la release: la misma release sirve a staging y a producción.
 */
export function indexingEnabled(): boolean {
  try {
    return siteIndexing().indexing;
  } catch {
    return false;
  }
}

/** Canonical absoluto solo con indexación aprobada (dominio real); sin ella no se inventa ninguna URL. */
export function canonical(path: `/${string}`): { alternates?: { canonical: string } } {
  return siteIndexing().indexing ? { alternates: { canonical: path } } : {};
}
