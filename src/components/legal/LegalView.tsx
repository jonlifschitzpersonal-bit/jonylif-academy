import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { PUBLIC_CONTACT_EMAIL } from "@/content/contact";
import type { LegalText } from "@/content/legal";

/** El correo de contacto, dentro de un párrafo, va como enlace. */
function withContactLink(text: string) {
  const parts = text.split(PUBLIC_CONTACT_EMAIL);
  return parts.flatMap((part, i) =>
    i === 0
      ? [part]
      : [
          <a key={i} className="text-link" href={`mailto:${PUBLIC_CONTACT_EMAIL}`}>
            {PUBLIC_CONTACT_EMAIL}
          </a>,
          part,
        ],
  );
}

/** Plantilla de texto legal aprobado: título, versión, fecha de aprobación y secciones. */
export function LegalView({ text }: { text: LegalText }) {
  return (
    <>
      <div className="wrap">
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: text.title }]} />
      </div>
      <article className="section" aria-labelledby="hero-title">
        <div className="wrap stack legal">
          <h1 id="hero-title" tabIndex={-1}>
            {text.title}
          </h1>
          <p className="hero-lead">{text.summary}</p>
          <p className="small muted">
            Versión {text.version} · vigente desde el {text.approvedAt}
          </p>
          {text.sections.map((s) => (
            <section key={s.heading} className="stack" aria-label={s.heading}>
              <h2>{s.heading}</h2>
              {s.paragraphs.map((p, i) => (
                <p key={i}>{withContactLink(p)}</p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </>
  );
}
