import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import type { LegalText } from "@/content/legal";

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
                <p key={i}>{p}</p>
              ))}
            </section>
          ))}
        </div>
      </article>
    </>
  );
}
