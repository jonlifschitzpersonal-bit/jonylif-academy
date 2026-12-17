import { COURSE, HOME_RESULTS, INSTRUCTOR, PLANNED_STATS, PROGRAM, levelStart, type FaqItem } from "@/content/academy";
import {
  Closing,
  Code,
  CtaLink,
  Faq,
  InstructorBio,
  InstructorPhoto,
  InstructorStats,
  METHOD_STEPS,
  PROGRAM_CTA,
  PROGRAM_SUMMARY,
  Screen,
  Window,
} from "./shared";

/**
 * Dirección C · Recorrido (UI UX Pro Max: «Scroll-Triggered Storytelling» sin efectos de scroll: capítulos legibles
 * en orden; Taste: dos screens para el capítulo largo, el resto de una).
 * La página sigue el programa de cero a experto como una línea de avance; metodología y resultados en una pantalla
 * cada uno; instructor y preguntas lado a lado al final.
 */
export function DirectionC({ eyebrow, faq }: { eyebrow: (l: string) => string; faq: FaqItem[] }) {
  return (
    <>
      <Screen
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        className="llc-course"
        title={
          <>
            {COURSE.nameLead}
            <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
      >
        <p className="ll-lead">{COURSE.subtitle}</p>
        <ol className="llc-track" aria-label="Niveles del programa">
          {PROGRAM.map((level) => (
            <li key={level.id}>
              <span className="ll-mono">Nivel {level.number}</span>
              <span>{level.title}</span>
            </li>
          ))}
        </ol>
        <div className="ll-row">
          <CtaLink {...PROGRAM_CTA} tone="dark" />
          <p className="ll-status">
            {COURSE.status} · {PLANNED_STATS.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(" · ")}
          </p>
        </div>
      </Screen>

      <Screen
        id="recorrido"
        eyebrow={eyebrow("Programa")}
        screens={2}
        title={
          <>
            Un camino claro. <em>Paso a paso.</em>
          </>
        }
      >
        <p className="ll-lead">{PROGRAM_SUMMARY}</p>
        <ol className="llc-path">
          {PROGRAM.map((level, i) => (
            <li key={level.id}>
              <span className="llc-node" aria-hidden="true" />
              <p className="ll-mono">Nivel {level.number}</p>
              <h3>{level.title}</h3>
              <ol className="llc-modules" start={levelStart(i)}>
                {level.modules.map((m) => (
                  <li key={m.id}>
                    <span className="ll-mono">{m.id}</span> {m.title}
                  </li>
                ))}
              </ol>
            </li>
          ))}
          <li className="llc-goal">
            <span className="llc-node" aria-hidden="true" />
            <p className="ll-mono">Al final</p>
            <h3>{METHOD_STEPS[3]!.text}</h3>
          </li>
        </ol>
      </Screen>

      <Screen id="metodologia" tone="paper" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <ol className="llc-method">
          {METHOD_STEPS.map((s) => (
            <li key={s.title}>
              <h3>{s.title}</h3>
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
        <ul className="llc-results">
          <li>
            <Window title="Ejemplo · aplicación">
              <Code mark="$">claude</Code>
              <Code mark="step">Crea el formulario de reservas</Code>
              <Code mark="ok">Pruebas en verde</Code>
            </Window>
            <h3>{HOME_RESULTS[0]!.title}</h3>
            <p>{HOME_RESULTS[0]!.text}</p>
          </li>
          <li>
            <Window title="Ejemplo · agentes">
              <Code mark="step">Product → UX → UI</Code>
              <Code mark="step">Critic revisa</Code>
              <Code mark="ok">Aprobado</Code>
            </Window>
            <h3>{HOME_RESULTS[1]!.title}</h3>
            <p>{HOME_RESULTS[1]!.text}</p>
          </li>
          <li>
            <Window title="Ejemplo · automatización">
              <Code mark="step">Entrada → Proceso</Code>
              <Code mark="err">Falta un dato</Code>
              <Code mark="ok">Control: correcto</Code>
            </Window>
            <h3>{HOME_RESULTS[2]!.title}</h3>
            <p>{HOME_RESULTS[2]!.text}</p>
          </li>
        </ul>
      </Screen>

      <div className="llc-pair">
        <Screen id={INSTRUCTOR.anchor} tone="paper" eyebrow={eyebrow("Instructor")} title={INSTRUCTOR.homeTitle}>
          <div className="llc-instructor">
            <InstructorPhoto className="llc-photo" />
            <div className="ll-text">
              <p className="ll-role">
                {INSTRUCTOR.name} · {INSTRUCTOR.role}
              </p>
              <InstructorBio short />
              <InstructorStats />
            </div>
          </div>
        </Screen>
        <Screen id="preguntas" tone="paper" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" className="ll-faq">
          <Faq items={faq} />
        </Screen>
      </div>

      <Closing eyebrow={eyebrow("Próximo paso")} />
    </>
  );
}
