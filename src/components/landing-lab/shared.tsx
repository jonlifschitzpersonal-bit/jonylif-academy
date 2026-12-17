import Image from "next/image";
import type { ReactNode } from "react";
import { Accordion } from "@/components/ui/Accordion";
import { ProfileText } from "@/components/ui/ProfileText";
import { COURSE, COURSE_INCLUDES, INSTRUCTOR, type FaqItem } from "@/content/academy";
import { keepShortWords } from "@/content/typography";

/**
 * Piezas comunes de las direcciones de la landing (DEV-23, laboratorio). Reglas tomadas de Taste Skill: una sección
 * por pantalla con su h2 primero y arriba, bordes iguales (`.wrap`), separación solo por cambio de fondo o espacio,
 * nada aparece al hacer scroll, un solo estilo de botón y ningún pie bajo las imágenes. Textos: solo los aprobados.
 */

export const METHOD_STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

export const PROGRAM_SUMMARY = "4 niveles, 11 módulos, 53 clases esenciales y 2 opcionales previstas.";
export const COURSE_CTA = { href: COURSE.path, label: "Ver la formación" };
export const PROGRAM_CTA = { href: `${COURSE.path}#${COURSE.programAnchor}`, label: "Ver programa" };

type Tone = "ivory" | "paper" | "dark";

/** Una pantalla: h2 primero, contenido arriba, alto mínimo de una (o dos) pantallas en escritorio. */
export function Screen({
  id,
  tone = "ivory",
  eyebrow,
  title,
  titleId,
  screens = 1,
  className,
  children,
}: {
  id: string;
  tone?: Tone;
  eyebrow?: string;
  title: ReactNode;
  titleId?: string;
  screens?: 1 | 2;
  className?: string;
  children?: ReactNode;
}) {
  const hid = titleId ?? `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={hid}
      className={["ll-screen", tone === "dark" ? "dark" : "", className ?? ""].join(" ").trim()}
      data-tone={tone}
      data-screens={screens}
    >
      <div className="wrap ll-wrap">
        <header className="ll-head">
          {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
          <h2 id={hid}>{typeof title === "string" ? keepShortWords(title) : title}</h2>
        </header>
        {children}
      </div>
    </section>
  );
}

/** Ventana de interfaz (terminal, editor o registro). El título dice qué es y si es un ejemplo. */
export function Window({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <figure className={["ll-window", className ?? ""].join(" ").trim()} aria-label={title}>
      <div className="ll-window-bar">
        <span className="ll-window-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="ll-window-title">{title}</span>
      </div>
      <div className="ll-window-body">{children}</div>
    </figure>
  );
}

/** Línea de código o de terminal. `mark`: + agregado, − quitado, ✓ correcto, ✕ falla, ● paso. */
export function Code({ mark, children, dim }: { mark?: "+" | "-" | "ok" | "err" | "step" | "$"; children: ReactNode; dim?: boolean }) {
  const symbol = mark === "ok" ? "✓" : mark === "err" ? "✕" : mark === "step" ? "●" : mark === "-" ? "−" : mark;
  return (
    <span className="ll-code" data-mark={mark ?? "none"} data-dim={dim ? "" : undefined}>
      <span className="ll-code-mark" aria-hidden="true">
        {symbol ?? " "}
      </span>
      <span>{children}</span>
    </span>
  );
}

export function CtaLink({ href, label, tone = "light" }: { href: string; label: string; tone?: "light" | "dark" }) {
  return (
    <a className={tone === "dark" ? "btn btn-dark ll-btn" : "btn ll-btn"} href={href}>
      {label} <span aria-hidden="true">→</span>
    </a>
  );
}

export function InstructorPhoto({ className }: { className?: string }) {
  const { photo } = INSTRUCTOR;
  return (
    <div className={["ll-photo", className ?? ""].join(" ").trim()}>
      <Image src={photo.src} width={520} height={520} alt={photo.alt} unoptimized />
    </div>
  );
}

export function InstructorBio({ short = false }: { short?: boolean }) {
  const bio = short ? INSTRUCTOR.courseBio : INSTRUCTOR.homeBio;
  return (
    <>
      {bio.map((p) => (
        <p key={p}>
          <ProfileText text={p} />
        </p>
      ))}
    </>
  );
}

export function InstructorStats({ big = false }: { big?: boolean }) {
  return (
    <dl className={big ? "ll-figures ll-figures-big" : "ll-figures"} aria-label="Trayectoria como instructor">
      {INSTRUCTOR.stats.map((s) => (
        <div key={s.label}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Faq({ items }: { items: FaqItem[] }) {
  return <Accordion items={items.map((q) => ({ id: q.id, title: q.question, content: <p>{q.answer}</p> }))} />;
}

/** Cierre: el h2 aprobado del cierre y la acción principal. */
export function Closing({ eyebrow }: { eyebrow: string }) {
  return (
    <Screen
      id="proximo-paso"
      tone="dark"
      eyebrow={eyebrow}
      className="ll-close"
      title={
        <>
          Todo empieza con <em>una idea.</em>
        </>
      }
    >
      <div className="ll-close-actions">
        <CtaLink {...COURSE_CTA} tone="dark" />
        <p className="ll-status">{COURSE.status}</p>
      </div>
    </Screen>
  );
}
