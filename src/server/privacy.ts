import { privacyCovers } from "@/content/legal";

/**
 * Enlace al aviso de privacidad en los formularios: solo si el aviso aprobado cubre la captación (gate Legal). La v1
 * cubre solo el sitio informativo; los formularios esperan la v2 (ADR-0026).
 */
export function privacyHref(): "/privacidad" | undefined {
  return privacyCovers("captacion") ? "/privacidad" : undefined;
}
