import { keepShortWords } from "@/content/typography";
import type { ReactNode } from "react";

/**
 * Sección de página: antetítulo con punto de color, H2 centrado, bajada opcional y contenido. `id` sirve de ancla
 * (p. ej. #programa) y el H2 etiqueta la región. `framed` la pone en el marco con textura: solo para el cierre.
 */
export function EditorialSection({
  id,
  eyebrow,
  title,
  lead,
  framed = false,
  children,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  lead?: ReactNode;
  framed?: boolean;
  children?: ReactNode;
}) {
  const titleId = `${id}-titulo`;
  return (
    <section id={id} aria-labelledby={titleId} className={framed ? "section frame" : "section"}>
      <div className="wrap stack">
        <div className="section-head">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={titleId}>{typeof title === "string" ? keepShortWords(title) : title}</h2>
          {lead ? <p className="section-lead">{lead}</p> : null}
        </div>
        {children}
      </div>
    </section>
  );
}
