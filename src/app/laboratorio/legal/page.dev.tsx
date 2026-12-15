import type { Metadata } from "next";
import { LegalView } from "@/components/legal/LegalView";

export const metadata: Metadata = { title: "Laboratorio · legal", robots: { index: false, follow: false } };

/**
 * Esqueleto de páginas legales con texto FICTICIO (solo `next dev`). Las páginas reales responden 404
 * hasta tener texto aprobado (src/content/legal.ts). Marcador: LAB-LOCAL-NO-PUBLICAR-4C1D.
 */
export default function LabLegalPage() {
  return (
    <LegalView
      text={{
        title: "Texto legal ficticio",
        summary: "Plantilla de revisión. No es una política ni un contrato vigente.",
        version: "0.0.0-lab",
        approvedAt: "(sin aprobar)",
        sections: [
          {
            heading: "Antes de publicar privacidad",
            paragraphs: [
              "Identificar responsable, finalidades y bases aplicables, proveedores, retención, derechos, contacto y analítica.",
            ],
          },
          {
            heading: "Antes de publicar términos",
            paragraphs: [
              "Validar identidad del titular, alcance del servicio gratuito, licencias de recursos y condiciones aplicables. Las condiciones de compra se definirán antes de abrir inscripciones.",
            ],
          },
        ],
      }}
    />
  );
}
