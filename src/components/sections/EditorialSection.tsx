import { keepShortWords } from "@/content/typography";
import type { ReactNode } from "react";

/**
 * Sección editorial: eyebrow numerado, H2 y contenido. `id` sirve de ancla (p. ej. #programa) y el H2
 * etiqueta la región. `tone="dark"` invierte los roles de color.
 */
export function EditorialSection({
  id,
  eyebrow,
  title,
  tone = "light",
  titleLabel,
  children,
}: {
  id: string;
  eyebrow: string;
  title: ReactNode;
  tone?: "light" | "dark";
  /** Texto del título cuando `title` va partido en letras (RevealText, que queda oculto para lectores). */
  titleLabel?: string;
  children?: ReactNode;
}) {
  const titleId = `${id}-titulo`;
  return (
    <section id={id} aria-labelledby={titleId} className={tone === "dark" ? "section dark" : "section"}>
      <div className="wrap stack">
        <div className="stack">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={titleId} aria-label={titleLabel}>
            {typeof title === "string" ? keepShortWords(title) : title}
          </h2>
        </div>
        {children}
      </div>
    </section>
  );
}

/** Numera los eyebrows en el orden en que se renderizan las secciones («02 / Resultados»). */
export function sectionCounter(start: number) {
  let n = start;
  return (label: string) => `${String(n++).padStart(2, "0")} / ${label}`;
}
