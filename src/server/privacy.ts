import { approvedLegalSlugs } from "@/content/legal";

/** Enlace al aviso de privacidad solo si está aprobado (gate Legal); si no, ningún formulario lo enlaza. */
export function privacyHref(): "/privacidad" | undefined {
  return approvedLegalSlugs().includes("privacidad") ? "/privacidad" : undefined;
}
