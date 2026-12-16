import type { Metadata } from "next";
import { connection } from "next/server";
import { Illustration } from "@/components/art/Illustration";
import { ProgramAccordion } from "@/components/course/ProgramAccordion";
import { EditorialSection, sectionCounter } from "@/components/sections/EditorialSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { FeatureCards } from "@/components/sections/FeatureCards";
import { Hero } from "@/components/sections/Hero";
import { InstructorSection } from "@/components/sections/InstructorSection";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { ButtonLink } from "@/components/ui/Button";
import { Stats } from "@/components/ui/Stats";
import {
  COURSE,
  COURSE_FAQ,
  COURSE_INCLUDES,
  COURSE_RESULTS,
  INSTRUCTOR,
  PLANNED_STATS,
  WAITLIST_PENDING,
  faqFor,
} from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";
import { captureOpen } from "@/server/capture";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

export const metadata: Metadata = {
  title: COURSE.name,
  description: `${COURSE.subtitle} Formación en preparación: programa previsto de 4 niveles y 11 módulos.`,
  ...canonical("/curso/claude-code"),
};

/**
 * Curso (DEV-05). Formación en preparación: sin fechas, precio, compra ni plazas.
 * La lista de espera muestra un estado informativo mientras la captación esté apagada; con CAPTURE_ENABLED
 * (gate Captación) enlaza al formulario (DEV-09). Se evalúa en cada petición, no en el build.
 */
export default async function CoursePage() {
  await connection();
  const waitlistOpen = captureOpen("waitlist_course");
  const eyebrow = sectionCounter(2);
  const hasResources = publicCatalog.resources.length > 0;

  return (
    <>
      <TrackView name="course_view" page="course" />
      <div className="wrap">
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Formación" }]} />
      </div>

      <Hero
        eyebrow="01 / Primera formación"
        badge={COURSE.status}
        title={
          <>
            {/* En dos líneas: si no, se corta en «Claude Code: De / Cero a Experto». */}
            {COURSE.nameLead} <br />
            <em>{COURSE.nameAccent}</em>
          </>
        }
        description={COURSE.subtitle}
        primary={{ href: `${COURSE.path}#${COURSE.programAnchor}`, label: "Ver programa" }}
        illustration="portadaCurso"
      >
        <Stats items={PLANNED_STATS} label="Programa previsto" />
        <p className="small muted">53 esenciales + 2 opcionales previstas. Requiere práctica con código, terminal y Git.</p>
      </Hero>

      <EditorialSection id="resultados" eyebrow={eyebrow("Resultados")} title="Qué podrás construir">
        <FeatureCards items={COURSE_RESULTS} />
      </EditorialSection>

      <EditorialSection id="proyecto" tone="dark" eyebrow={eyebrow("Proyecto")} title="Construye un sistema real">
        <div className="two">
          <Illustration name="agentes" framed label="AI Product Studio: esquema del proyecto previsto" />
          <div className="stack">
            <h3>Cuatro especialistas, un objetivo</h3>
            <p>Trabaja con decisiones compartidas, pruebas y correcciones verificables.</p>
            <p className="muted">
              Proyecto integrador previsto: AI Product Studio, con especialistas de Product Design, UX, UI y Critic.
            </p>
          </div>
        </div>
      </EditorialSection>

      <EditorialSection
        id={COURSE.programAnchor}
        eyebrow={eyebrow("Programa")}
        title={
          <>
            Un camino claro. <em>Paso a paso.</em>
          </>
        }
      >
        <p>4 niveles, 11 módulos, 53 clases esenciales y 2 opcionales previstas.</p>
        <ProgramAccordion />
      </EditorialSection>

      <EditorialSection id="incluye" eyebrow={eyebrow("Metodología")} title="Qué incluye la formación">
        <FeatureCards items={COURSE_INCLUDES} />
      </EditorialSection>

      <EditorialSection id="requisitos" eyebrow={eyebrow("Requisitos")} title="¿Es para ti?">
        <div className="two">
          <div className="stack">
            <h3>Diseñadores, creadores y desarrolladores</h3>
            <p>Para personas que quieran construir con IA y estén dispuestas a practicar.</p>
          </div>
          <div className="card">
            <h3>Antes de empezar</h3>
            <p>
              No hace falta una carrera de programación. Necesitarás leer código y utilizar terminal y Git durante el
              recorrido.
            </p>
            <p className="muted">Los costes de herramientas externas son independientes.</p>
          </div>
        </div>
      </EditorialSection>

      <InstructorSection
        id={INSTRUCTOR.anchor}
        eyebrow={eyebrow("Instructor")}
        title={INSTRUCTOR.courseTitle}
        bio={INSTRUCTOR.courseBio}
      />

      <FaqSection id="preguntas" eyebrow={eyebrow("FAQ")} title="Resuelve tus dudas" items={faqFor(COURSE_FAQ, hasResources)} />

      <EditorialSection
        id="lista-de-espera"
        tone="dark"
        eyebrow={eyebrow("Lista de espera")}
        title={
          <>
            Tu próximo paso empieza <em>aquí.</em>
          </>
        }
      >
        <div className="two">
          <p>Recibe información cuando abra la inscripción. No supone una compra ni reserva una plaza.</p>
          {waitlistOpen ? (
            <div className="panel">
              <p className="eyebrow">Paso siguiente</p>
              <h3>Lista de espera abierta</h3>
              <p>Déjanos tu correo y te avisaremos cuando abra la inscripción.</p>
              <ButtonLink href={`${COURSE.path}/lista-de-espera`} block>
                Unirme a la lista de espera
              </ButtonLink>
            </div>
          ) : (
            <div className="panel">
              <p className="eyebrow">Paso siguiente</p>
              <h3>{WAITLIST_PENDING.title}</h3>
              <p>{WAITLIST_PENDING.status}</p>
            </div>
          )}
        </div>
      </EditorialSection>
    </>
  );
}
