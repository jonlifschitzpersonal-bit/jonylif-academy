import { COURSE, HOME_RESULTS, INSTRUCTOR, PLANNED_STATS, PROGRAM, levelStart, type FaqItem } from "@/content/academy";
import {
  Closing,
  CtaLink,
  Faq,
  InstructorBio,
  InstructorPhoto,
  InstructorStats,
  METHOD_STEPS,
  PROGRAM_CTA,
  PROGRAM_SUMMARY,
  Screen,
} from "./shared";

/**
 * Dirección A · Índice editorial (UI UX Pro Max: «Minimal Single Column» + estilo suizo; Taste: tipo como momento).
 * Todo es tipografía: números grandes, el programa como índice, la metodología en cuatro columnas y los resultados
 * como filas. Sin imágenes salvo la foto del instructor.
 */
export function DirectionA({ eyebrow, faq }: { eyebrow: (l: string) => string; faq: FaqItem[] }) {
  return (
    <>
      <Screen
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        className="lla-course"
        title={
          <>
            {COURSE.nameLead}
            <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
      >
        <p className="ll-lead">{COURSE.subtitle}</p>
        <dl className="lla-numbers" aria-label="Programa previsto">
          {PLANNED_STATS.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="ll-row">
          <CtaLink {...PROGRAM_CTA} tone="dark" />
          <p className="ll-status">{COURSE.status}</p>
        </div>
      </Screen>

      <Screen
        id="programa-indice"
        eyebrow={eyebrow("Programa")}
        screens={2}
        title={
          <>
            Un camino claro. <em>Paso a paso.</em>
          </>
        }
      >
        <p className="ll-lead">{PROGRAM_SUMMARY}</p>
        <ol className="lla-index">
          {PROGRAM.map((level, i) => (
            <li key={level.id}>
              <span className="lla-index-num" aria-hidden="true">
                {level.number}
              </span>
              <div>
                <h3>
                  <span className="sr-only">Nivel {level.number}: </span>
                  {level.title}
                </h3>
                <ol className="lla-modules" start={levelStart(i)}>
                  {level.modules.map((m) => (
                    <li key={m.id}>
                      <span className="ll-mono">{m.id}</span> {m.title}
                    </li>
                  ))}
                </ol>
              </div>
            </li>
          ))}
        </ol>
      </Screen>

      <Screen id="metodologia" tone="paper" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <ol className="lla-method">
          {METHOD_STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="ll-mono" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <p className="lla-word">{s.title}</p>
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
        <ul className="lla-results">
          {HOME_RESULTS.map((r) => (
            <li key={r.title}>
              <p className="lla-word">{r.title}</p>
              <p>{r.text}</p>
            </li>
          ))}
        </ul>
      </Screen>

      <Screen id={INSTRUCTOR.anchor} tone="paper" eyebrow={eyebrow("Instructor")} title={INSTRUCTOR.homeTitle}>
        <div className="lla-instructor">
          <div className="ll-text">
            <p className="ll-role">
              {INSTRUCTOR.name} · {INSTRUCTOR.role}
            </p>
            <InstructorBio />
            <InstructorStats />
          </div>
          <InstructorPhoto />
        </div>
      </Screen>

      <Screen id="preguntas" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" className="ll-faq">
        <Faq items={faq} />
      </Screen>

      <Closing eyebrow={eyebrow("Próximo paso")} />
    </>
  );
}
