import Image from "next/image";
import type { ReactNode } from "react";
import { Accordion } from "@/components/ui/Accordion";
import { ProfileText } from "@/components/ui/ProfileText";
import {
  COURSE,
  COURSE_INCLUDES,
  HOME_RESULTS,
  INSTRUCTOR,
  PLANNED_STATS,
  PROGRAM,
  levelStart,
  type FaqItem,
} from "@/content/academy";
import { keepShortWords } from "@/content/typography";

/**
 * La portada después del hero y la frase fija (DEV-23, ADR-0025): la dirección A, «índice editorial», que eligió el
 * propietario. Todo es tipografía: números grandes, el programa como índice, la metodología en cuatro columnas y los
 * resultados en filas; la única imagen es la foto del instructor.
 * Reglas tomadas de Taste Skill: una sección por pantalla con su h2 primero y arriba, bordes iguales (`.wrap`),
 * separación solo por cambio de fondo, nada aparece al hacer scroll, un solo estilo de botón y una escala de títulos,
 * sin pie bajo las imágenes. Textos: solo los aprobados.
 */

const METHOD_STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

const PROGRAM_SUMMARY = "4 niveles, 11 módulos, 53 clases esenciales y 2 opcionales previstas.";

type Tone = "ivory" | "paper" | "dark";

/** Una pantalla: h2 primero, contenido arriba, alto mínimo de una (o dos) pantallas en escritorio. */
function Screen({
  id,
  tone = "ivory",
  eyebrow,
  title,
  screens = 1,
  className,
  children,
}: {
  id: string;
  tone?: Tone;
  eyebrow: string;
  title: ReactNode;
  screens?: 1 | 2;
  className?: string;
  children: ReactNode;
}) {
  const hid = `${id}-titulo`;
  return (
    <section
      id={id}
      aria-labelledby={hid}
      className={["land-screen", tone === "dark" ? "dark" : "", className ?? ""].join(" ").trim()}
      data-tone={tone}
      data-screens={screens}
    >
      <div className="wrap land-wrap">
        <header className="land-head">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id={hid}>{typeof title === "string" ? keepShortWords(title) : title}</h2>
        </header>
        {children}
      </div>
    </section>
  );
}

function CtaLink({ href, label, tone = "light" }: { href: string; label: string; tone?: "light" | "dark" }) {
  return (
    <a className={tone === "dark" ? "btn btn-dark land-btn" : "btn land-btn"} href={href}>
      {label} <span aria-hidden="true">→</span>
    </a>
  );
}

export function HomeSections({ eyebrow, faq }: { eyebrow: (label: string) => string; faq: FaqItem[] }) {
  const { photo } = INSTRUCTOR;
  return (
    <>
      <Screen
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        title={
          <>
            {COURSE.nameLead} <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
      >
        <p className="land-lead">{COURSE.subtitle}</p>
        <dl className="land-numbers" aria-label="Programa previsto">
          {PLANNED_STATS.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="land-row">
          <CtaLink href={`${COURSE.path}#${COURSE.programAnchor}`} label="Ver programa" tone="dark" />
          <p className="land-status">{COURSE.status}</p>
        </div>
      </Screen>

      <Screen
        id="programa"
        eyebrow={eyebrow("Programa")}
        screens={2}
        title={
          <>
            Un camino claro. <em>Paso a paso.</em>
          </>
        }
      >
        <p className="land-lead">{PROGRAM_SUMMARY}</p>
        <ol className="land-index">
          {PROGRAM.map((level, i) => (
            <li key={level.id}>
              <span className="land-index-num" aria-hidden="true">
                {level.number}
              </span>
              <div>
                <h3>
                  <span className="sr-only">Nivel {level.number}: </span>
                  {level.title}
                </h3>
                <ol className="land-modules" start={levelStart(i)}>
                  {level.modules.map((m) => (
                    <li key={m.id}>
                      <span className="land-mono">{m.id}</span> {m.title}
                    </li>
                  ))}
                </ol>
              </div>
            </li>
          ))}
        </ol>
      </Screen>

      <Screen id="metodologia" tone="paper" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <ol className="land-method">
          {METHOD_STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="land-mono" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="land-word">{s.title}</p>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </Screen>

      <Screen
        id="resultados"
        eyebrow={eyebrow("Resultados")}
        title={
          <>
            De las ideas a <em>proyectos reales.</em>
          </>
        }
      >
        <ul className="land-results">
          {HOME_RESULTS.map((r) => (
            <li key={r.title}>
              <p className="land-word">{r.title}</p>
              <p>{r.text}</p>
            </li>
          ))}
        </ul>
      </Screen>

      <Screen id={INSTRUCTOR.anchor} tone="paper" eyebrow={eyebrow("Instructor")} title={INSTRUCTOR.homeTitle}>
        <div className="land-instructor">
          <div className="land-text">
            <p className="land-role">
              {INSTRUCTOR.name} · {INSTRUCTOR.role}
            </p>
            {INSTRUCTOR.homeBio.map((p) => (
              <p key={p}>
                <ProfileText text={p} />
              </p>
            ))}
            <dl className="land-figures" aria-label="Trayectoria como instructor">
              {INSTRUCTOR.stats.map((s) => (
                <div key={s.label}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="land-photo">
            <Image src={photo.src} width={520} height={520} alt={photo.alt} loading="lazy" unoptimized />
          </div>
        </div>
      </Screen>

      <Screen id="preguntas" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" className="land-faq">
        <Accordion items={faq.map((q) => ({ id: q.id, title: q.question, content: <p>{q.answer}</p> }))} />
      </Screen>

      <Screen
        id="proximo-paso"
        tone="dark"
        eyebrow={eyebrow("Próximo paso")}
        title={
          <>
            Todo empieza con <em>una idea.</em>
          </>
        }
      >
        <div className="land-close-actions">
          <CtaLink href={COURSE.path} label="Ver la formación" tone="dark" />
          <p className="land-status">{COURSE.status}</p>
        </div>
      </Screen>
    </>
  );
}
