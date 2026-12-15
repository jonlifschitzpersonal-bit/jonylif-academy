import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { CaptureFlow } from "@/components/flow/CaptureFlow";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { COURSE } from "@/content/academy";
import { captureOpen } from "@/server/capture";
import { privacyHref } from "@/server/privacy";

export const metadata: Metadata = {
  title: "Lista de espera",
  description: "Recibe un aviso cuando abra la inscripción a la formación. No es una compra ni una reserva de plaza.",
  // Vista de flujo: nunca indexable, aunque se apruebe la indexación del sitio.
  robots: { index: false, follow: false },
};

/**
 * Lista de espera del curso (DEV-09, vista registro-curso). Se evalúa en cada petición: con la captación
 * apagada responde 404 real, sin formulario. El estado «Revisa tu correo» depende solo de la respuesta del servidor.
 */
export default async function WaitlistPage() {
  await connection();
  if (!captureOpen("waitlist_course")) notFound();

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
        <CaptureFlow
          purpose="waitlist_course"
          noticeVersion={CAPTURE_NOTICE_VERSION}
          privacyHref={privacyHref()}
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
