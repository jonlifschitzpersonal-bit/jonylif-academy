import type { Metadata } from "next";
import { LabConfirm, LabRecovery } from "../lab-flows";

export const metadata: Metadata = { title: "Laboratorio · confirmación", robots: { index: false, follow: false } };

/**
 * Confirmación y recuperación (DEV-10) con transporte simulado: solo `next dev`, sin red ni datos.
 * `?p=roadmap` muestra los textos del roadmap.
 */
export default async function LabConfirmPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const purpose = p === "roadmap" ? "roadmap_delivery" : "waitlist_course";
  return (
    <section className="section">
      <div className="wrap stack">
        <p className="note">Laboratorio local: no hay llamadas de red ni se guardan datos. El token es sintético.</p>
        <LabConfirm purpose={purpose} />
        <h2>Solicita un nuevo enlace</h2>
        <LabRecovery purpose={purpose} />
      </div>
    </section>
  );
}
