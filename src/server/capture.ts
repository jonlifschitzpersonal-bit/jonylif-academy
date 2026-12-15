import { publicCatalog } from "@/content/public-catalog";
import { ROADMAP_ID } from "@/domain/catalog/library";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { parseServerEnv, type ServerEnv } from "./env";

/** R00 publicado en la proyección pública (DEV-03/06). Sin él, no se solicita ni se muestra la guía. */
export const ROADMAP_PUBLISHED = publicCatalog.resources.some((r) => r.id === ROADMAP_ID);

/**
 * ¿Se aceptan solicitudes de este propósito? Se evalúa en cada petición (página y API), con la configuración
 * de servidor: un flag de interfaz no protege nada.
 * - Curso: CAPTURE_ENABLED.
 * - Roadmap: además ROADMAP_DELIVERY_ENABLED y R00 publicado (gate de publicación).
 */
export function captureOpenFor(env: ServerEnv, purpose: RequestablePurpose, roadmapPublished = ROADMAP_PUBLISHED): boolean {
  if (!env.CAPTURE_ENABLED) return false;
  if (purpose === "roadmap_delivery") return env.ROADMAP_DELIVERY_ENABLED && roadmapPublished;
  return true;
}

/** Versión para páginas: si la configuración es inválida, falla cerrado (sin formulario). */
export function captureOpen(purpose: RequestablePurpose): boolean {
  try {
    return captureOpenFor(parseServerEnv(process.env), purpose);
  } catch {
    return false;
  }
}
