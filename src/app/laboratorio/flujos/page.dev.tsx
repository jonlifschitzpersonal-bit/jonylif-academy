import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { LabCaptureFlow } from "./lab-flows";

export const metadata: Metadata = { title: "Laboratorio · flujos", robots: { index: false, follow: false } };

/** Lista de espera con transporte simulado (solo `next dev`): estados de carga, error y pendiente sin red ni datos. */
export default function LabFlowsPage() {
  return (
    <section className="section">
      <div className="wrap stack">
        <p className="note">Laboratorio local: no hay llamadas de red ni se guardan datos. Usa direcciones @example.test.</p>
        <LabCaptureFlow
          purpose="waitlist_course"
          noticeVersion={CAPTURE_NOTICE_VERSION}
          intro={
            <>
              <p className="eyebrow">Claude Code / lista de espera</p>
              <h1>
                Tu próximo paso <em>empieza aquí.</em>
              </h1>
              <p>Recibe un aviso cuando abra la inscripción. No es una compra ni una reserva de plaza.</p>
              <p className="small muted">Puedes consultar el temario sin registrarte.</p>
              <div className="actions">
                <ButtonLink href="/laboratorio" variant="secondary">
                  Volver al laboratorio
                </ButtonLink>
              </div>
            </>
          }
        />
      </div>
    </section>
  );
}
