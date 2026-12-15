import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CaptureFlow } from "@/components/flow/CaptureFlow";
import { RecoveryForm } from "@/components/flow/RecoveryForm";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CAPTURE_NOTICE_VERSION, RECOVERY_TEXT } from "@/content/capture";
import { COURSE } from "@/content/academy";
import { captureOpen, marketingOpen } from "@/server/capture";
import { privacyHref } from "@/server/privacy";
import { TrackView } from "@/components/analytics/TrackView";

export const metadata: Metadata = {
  title: "Lista de espera",
  description: "Recibe un aviso cuando abra la inscripción a la formación. No es una compra ni una reserva de plaza.",
  // Vista de flujo: nunca indexable, aunque se apruebe la indexación del sitio.
  robots: { index: false, follow: false },
};

/**
 * Lista de espera del curso (DEV-09, vista registro-curso). Se evalúa en cada petición: con la captación
 * apagada responde 404 real, sin formulario. El estado «Revisa tu correo» depende solo de la respuesta del servidor.
 * `?recuperar=1` muestra el estado «Solicita un nuevo enlace» (DEV-10, vista recuperar-curso): sin datos en la URL.
 */
export default async function WaitlistPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  if (!captureOpen("waitlist_course")) notFound();
  const { recuperar } = await searchParams;

  if (recuperar !== undefined) {
    return (
      <section className="section">
        <div className="wrap stack">
          <Breadcrumbs
            items={[
              { label: "Inicio", href: "/" },
              { label: "Formación", href: COURSE.path },
              { label: "Lista de espera", href: "/curso/claude-code/lista-de-espera" },
              { label: "Recuperación" },
            ]}
          />
          <div className="flow-layout">
            <div className="stack">
              <p className="eyebrow">{RECOVERY_TEXT.eyebrow}</p>
              <h1>
                {RECOVERY_TEXT.titleLead} <em>{RECOVERY_TEXT.titleAccent}</em>
              </h1>
              <p>{RECOVERY_TEXT.intro}</p>
              <div className="actions">
                <ButtonLink href="/curso/claude-code/lista-de-espera" variant="secondary">
                  {RECOVERY_TEXT.back}
                </ButtonLink>
              </div>
            </div>
            <RecoveryForm purpose="waitlist_course" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="wrap stack">
        <Breadcrumbs
          items={[
            { label: "Inicio", href: "/" },
            { label: "Formación", href: COURSE.path },
            { label: "Lista de espera" },
          ]}
        />
        {/* Solo cuando el formulario está visible (captación abierta en esta petición). */}
        <TrackView name="waitlist_form_view" page="waitlist_form" />
        <CaptureFlow
          purpose="waitlist_course"
          noticeVersion={CAPTURE_NOTICE_VERSION}
          privacyHref={privacyHref()}
          marketingOptIn={marketingOpen()}
          intro={
            <>
              <p className="eyebrow">Claude Code / lista de espera</p>
              <h1>
                Tu próximo paso <em>empieza aquí.</em>
              </h1>
              <p>Recibe un aviso cuando abra la inscripción. No es una compra ni una reserva de plaza.</p>
              <p className="small muted">Puedes consultar el temario sin registrarte.</p>
              <div className="actions">
                <ButtonLink href={COURSE.path} variant="secondary">
                  Volver al curso
                </ButtonLink>
              </div>
            </>
          }
        />
      </div>
    </section>
  );
}
