import type { Metadata } from "next";
import { DrawIllustration } from "@/components/art/DrawIllustration";
import { MethodSteps } from "@/components/motion/MethodSteps";
import { TerminalSession } from "@/components/motion/TerminalSession";
import { EditorialSection, sectionCounter } from "@/components/sections/EditorialSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { FeatureCards } from "@/components/sections/FeatureCards";
import { Hero } from "@/components/sections/Hero";
import { InstructorSection } from "@/components/sections/InstructorSection";
import { ButtonLink } from "@/components/ui/Button";
import { Stats } from "@/components/ui/Stats";
import { COURSE, COURSE_INCLUDES, HOME_FAQ, HOME_RESULTS, INSTRUCTOR, PLANNED_STATS, faqFor } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

export const metadata: Metadata = {
  title: { absolute: "jonylif academy — Aprende a construir con inteligencia artificial" },
  description:
    "Academia de inteligencia artificial en español. Primera formación en preparación: Claude Code: De Cero a Experto.",
  ...canonical("/"),
};

/** Pasos de la metodología con textos ya aprobados (COURSE_INCLUDES y el proyecto integrador). */
const METHOD_STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

/**
 * Inicio (DEV-05). Orden del prototipo: hero, primera formación, resultados, metodología, [recursos],
 * instructor, FAQ y CTA final. La sección de recursos se omite mientras no haya recursos aprobados (DEV-06).
 * Movimiento (DEV-19, ADR-0019): terminal en el hero, ilustraciones que se dibujan y metodología en ciclo.
 */
export default function HomePage() {
  const eyebrow = sectionCounter(2);
  const hasResources = publicCatalog.resources.length > 0;

  return (
    <>
      <TrackView name="home_view" page="home" />
      <Hero
        eyebrow="Academia de inteligencia artificial"
        title={
          <>
            Aprende a construir con <em>inteligencia artificial.</em>
          </>
        }
        description="Desde tus primeros pasos hasta crear aplicaciones, agentes y automatizaciones. Aprende mediante proyectos y en español."
        primary={{ href: COURSE.path, label: "Ver la formación" }}
        media={<TerminalSession />}
      />

      <EditorialSection
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        title={
          <>
            {COURSE.nameLead} <em>{COURSE.nameAccent}</em>
          </>
        }
      >
        <div className="two">
          <div className="stack">
            <p>{COURSE.subtitle}</p>
            <Stats items={PLANNED_STATS} label="Programa previsto" />
            <ButtonLink href={`${COURSE.path}#${COURSE.programAnchor}`} arrow>
              Conoce el programa
            </ButtonLink>
          </div>
          <DrawIllustration name="portadaCurso" framed />
        </div>
      </EditorialSection>

      <EditorialSection
        id="resultados"
        eyebrow={eyebrow("Resultados")}
        title={
          <>
            De las ideas a <em>proyectos reales.</em>
          </>
        }
      >
        <FeatureCards items={HOME_RESULTS} />
      </EditorialSection>

      <EditorialSection id="metodologia" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <div className="two">
          <DrawIllustration name="reservas" framed />
          <div className="stack">
            <p>
              Aprende mediante ejemplos progresivos. Comprueba qué funciona y corrige los problemas antes de continuar.
            </p>
            <MethodSteps steps={METHOD_STEPS} />
          </div>
        </div>
      </EditorialSection>

      <InstructorSection
        id={INSTRUCTOR.anchor}
        eyebrow={eyebrow("Instructor")}
        title={INSTRUCTOR.homeTitle}
        bio={INSTRUCTOR.homeBio}
      />

      <FaqSection id="preguntas" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" items={faqFor(HOME_FAQ, hasResources)} />

      <EditorialSection
        id="proximo-paso"
        tone="dark"
        eyebrow={eyebrow("Próximo paso")}
        title={
          <>
            Todo empieza con <em>una idea.</em>
          </>
        }
      >
        <div className="actions">
          <ButtonLink href={COURSE.path} arrow>
            Ver la formación
          </ButtonLink>
        </div>
      </EditorialSection>
    </>
  );
}
