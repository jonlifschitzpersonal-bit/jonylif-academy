import Image from "next/image";
import type { ReactNode } from "react";
import { Illustration } from "@/components/art/Illustration";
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
 * La portada después del hero y la frase fija (ADR-0027, reemplaza la dirección A de ADR-0025): mismos textos y mismo
 * orden, en tarjetas. Secciones blancas separadas por aire; el punto del antetítulo rota cian, amarillo y coral; nada
 * aparece al hacer scroll; el único marco con textura es el cierre. Textos: solo los aprobados.
 */

const METHOD_STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

const PROGRAM_SUMMARY = "4 niveles, 11 módulos, 53 clases esenciales y 2 opcionales previstas.";

type Hue = "cyan" | "yellow" | "coral";
const TRIO: readonly Hue[] = ["cyan", "yellow", "coral"];

function Heading({ id, eyebrow, title, lead }: { id: string; eyebrow: string; title: ReactNode; lead?: string }) {
  return (
    <header className="land-head">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id}>{typeof title === "string" ? keepShortWords(title) : title}</h2>
      {lead ? <p className="land-lead">{lead}</p> : null}
    </header>
  );
}

function Screen({
  id,
  hue,
  eyebrow,
  title,
  lead,
  className,
  children,
}: {
  id: string;
  hue: Hue;
  eyebrow: string;
  title: ReactNode;
  lead?: string;
  className?: string;
  children: ReactNode;
}) {
  const hid = `${id}-titulo`;
  return (
    <section id={id} aria-labelledby={hid} className={["land-screen", className].filter(Boolean).join(" ")} data-hue={hue}>
      <div className="wrap land-wrap">
        <Heading id={hid} eyebrow={eyebrow} title={title} {...(lead ? { lead } : {})} />
        {children}
      </div>
    </section>
  );
}

function CtaLink({ href, label }: { href: string; label: string }) {
  return (
    <a className="btn" href={href}>
      {label}{" "}
      <span className="btn-icon" aria-hidden="true">
        →
      </span>
    </a>
  );
}

export function HomeSections({ faq }: { faq: FaqItem[] }) {
  const { photo } = INSTRUCTOR;
  return (
    <>
      <Screen
        id="formacion"
        hue="cyan"
        eyebrow="Primera formación"
        title={
          <>
            {COURSE.nameLead} <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
        lead={COURSE.subtitle}
      >
        <dl className="land-numbers" aria-label="Programa previsto">
          {PLANNED_STATS.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="land-row">
          <CtaLink href={`${COURSE.path}#${COURSE.programAnchor}`} label="Ver programa" />
          <p className="land-status">{COURSE.status}</p>
        </div>
      </Screen>

      <Screen
        id="programa"
        hue="yellow"
        eyebrow="Programa"
        title={
          <>
            Un camino claro. <em>Paso a paso.</em>
          </>
        }
        lead={PROGRAM_SUMMARY}
      >
        <ol className="land-levels">
          {PROGRAM.map((level, i) => (
            <li key={level.id}>
              <span className="step-number" aria-hidden="true">
                {level.number}
              </span>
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
            </li>
          ))}
        </ol>
      </Screen>

      <Screen id="metodologia" hue="coral" eyebrow="Metodología" title="Aprende. Practica. Comprueba. Construye.">
        <ol className="land-method">
          {METHOD_STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="step-number" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </Screen>

      <Screen
        id="resultados"
        hue="cyan"
        eyebrow="Resultados"
        title={
          <>
            De las ideas a <em>proyectos reales.</em>
          </>
        }
      >
        <ul className="land-results">
          {HOME_RESULTS.map((r, i) => (
            <li key={r.title} data-hue={TRIO[i]}>
              {r.art ? <Illustration name={r.art} /> : null}
              <div className="land-results-text">
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Screen>

      <Screen id={INSTRUCTOR.anchor} hue="yellow" eyebrow="Instructor" title={INSTRUCTOR.homeTitle}>
        <div className="land-instructor">
          <div className="land-photo">
            <Image src={photo.src} width={520} height={520} alt={photo.alt} loading="lazy" unoptimized />
          </div>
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
        </div>
      </Screen>

      <Screen id="preguntas" hue="coral" eyebrow="FAQ" title="Preguntas frecuentes" className="land-faq">
        <Accordion items={faq.map((q) => ({ id: q.id, title: q.question, content: <p>{q.answer}</p> }))} />
      </Screen>

      <section id="proximo-paso" aria-labelledby="proximo-paso-titulo" className="land-screen land-close frame" data-hue="cyan">
        <div className="wrap land-wrap">
          <div className="land-panel">
            <Heading
              id="proximo-paso-titulo"
              eyebrow="Próximo paso"
              title={
                <>
                  Todo empieza con <em>una idea.</em>
                </>
              }
            />
            <div className="land-close-actions">
              <CtaLink href={COURSE.path} label="Ver la formación" />
              <p className="land-status">{COURSE.status}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
