import { COURSE, HOME_RESULTS, INSTRUCTOR, PLANNED_STATS, PROGRAM, type FaqItem } from "@/content/academy";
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
  Screen,
  Window,
} from "./shared";

/**
 * Dirección B · Producto en pantalla (UI UX Pro Max: «Product Demo + Features»; Taste: la interfaz real del producto
 * grande, en una ventana, y secciones de funciones con composiciones distintas).
 * Cada sección muestra lo que se hace con Claude Code: el programa como archivo, un diff, una sesión de agentes,
 * el registro de una automatización y una corrida de pruebas. Todo marcado como ejemplo en la barra de la ventana.
 */
export function DirectionB({ eyebrow, faq }: { eyebrow: (l: string) => string; faq: FaqItem[] }) {
  return (
    <>
      <Screen
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        className="llb-course"
        title={
          <>
            {COURSE.nameLead}
            <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
      >
        <div className="llb-split">
          <div className="ll-text">
            <p className="ll-lead">{COURSE.subtitle}</p>
            <dl className="ll-figures" aria-label="Programa previsto">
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
          </div>
          <Window title="claude-code/programa.md" className="llb-program">
            <Code dim># {COURSE.name}</Code>
            {PROGRAM.map((level) => (
              <span key={level.id} className="llb-level">
                <Code mark="step">
                  Nivel {level.number} · {level.title}
                </Code>
                {level.modules.map((m) => (
                  <Code key={m.id}>
                    <span className="ll-accent">{m.id}</span> {m.title}
                  </Code>
                ))}
              </span>
            ))}
          </Window>
        </div>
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
        <div className="llb-bento">
          <article className="llb-cell llb-cell-main">
            <Window title="Ejemplo · reservas/form.tsx">
              <Code dim>@@ validar antes de confirmar @@</Code>
              <Code mark="-">{"if (!fecha) return;"}</Code>
              <Code mark="+">{'if (!fecha) return error("Elige una fecha.");'}</Code>
              <Code mark="+">{'if (!horario) return error("Elige un horario.");'}</Code>
              <Code mark="+">{"if (!hayCupo(fecha, horario)) return error(SIN_CUPO);"}</Code>
              <Code>{"return confirmar({ fecha, horario });"}</Code>
            </Window>
            <h3>{HOME_RESULTS[0]!.title}</h3>
            <p>{HOME_RESULTS[0]!.text}</p>
          </article>
          <article className="llb-cell">
            <Window title="Ejemplo · equipo de agentes">
              <Code mark="step">Product · define el objetivo</Code>
              <Code mark="step">UX · ordena el flujo</Code>
              <Code mark="step">UI · construye la pantalla</Code>
              <Code mark="ok">Critic · revisa y aprueba</Code>
            </Window>
            <h3>{HOME_RESULTS[1]!.title}</h3>
            <p>{HOME_RESULTS[1]!.text}</p>
          </article>
          <article className="llb-cell">
            <Window title="Ejemplo · proceso automático">
              <Code mark="step">Entrada recibida</Code>
              <Code mark="err">Verificación: falta un dato</Code>
              <Code mark="step">Vuelve a proceso</Code>
              <Code mark="ok">Control: correcto</Code>
            </Window>
            <h3>{HOME_RESULTS[2]!.title}</h3>
            <p>{HOME_RESULTS[2]!.text}</p>
          </article>
        </div>
      </Screen>

      <Screen id="metodologia" tone="paper" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <div className="llb-split llb-split-reverse">
          <ol className="llb-steps">
            {METHOD_STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="ll-mono" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <Window title="Ejemplo · npm test">
            <Code mark="$">npm test</Code>
            <Code mark="ok">la reserva pide una fecha</Code>
            <Code mark="ok">la reserva pide un horario</Code>
            <Code mark="ok">sin cupo, avisa y no confirma</Code>
            <Code mark="ok">la confirmación se anuncia</Code>
            <Code dim>4 pruebas pasaron</Code>
          </Window>
        </div>
      </Screen>

      <Screen id={INSTRUCTOR.anchor} eyebrow={eyebrow("Instructor")} title={INSTRUCTOR.homeTitle}>
        <div className="llb-split llb-instructor">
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

      <Screen id="preguntas" tone="paper" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" className="ll-faq">
        <Faq items={faq} />
      </Screen>

      <Closing eyebrow={eyebrow("Próximo paso")} />
    </>
  );
}
