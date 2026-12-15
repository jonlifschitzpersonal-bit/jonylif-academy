/**
 * Textos legales. Ninguno está aprobado (gate Legal): mientras el valor sea null, la página responde 404
 * y no se enlaza. Un texto se agrega aquí solo cuando su versión revisada esté aprobada por el propietario.
 */
export type LegalSection = { heading: string; paragraphs: string[] };
export type LegalText = { title: string; summary: string; version: string; approvedAt: string; sections: LegalSection[] };

export const LEGAL_TEXTS: Record<"privacidad" | "terminos", LegalText | null> = {
  privacidad: null,
  terminos: null,
};

export function approvedLegalSlugs(): string[] {
  return Object.entries(LEGAL_TEXTS)
    .filter(([, text]) => text !== null)
    .map(([slug]) => slug);
}
