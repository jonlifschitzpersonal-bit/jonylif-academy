import type { Metadata } from "next";
import { HomeScroll } from "@/components/motion/HomeScroll";
import { RevealText, revealLabel, type RevealSegment } from "@/components/motion/RevealText";
import { TerminalSession } from "@/components/motion/TerminalSession";
import { ClosingScene } from "@/components/motion/scenes/ClosingScene";
import { HomeBridge } from "@/components/motion/scenes/HomeBridge";
import { InstructorScene } from "@/components/motion/scenes/InstructorScene";
import { MethodScene } from "@/components/motion/scenes/MethodScene";
import { ProgramAssembly } from "@/components/motion/scenes/ProgramAssembly";
import { ResultsDemos } from "@/components/motion/scenes/ResultsDemos";
import { EditorialSection, sectionCounter } from "@/components/sections/EditorialSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { Hero } from "@/components/sections/Hero";
import { InstructorSection } from "@/components/sections/InstructorSection";
import { COURSE, COURSE_INCLUDES, HOME_FAQ, INSTRUCTOR, faqFor } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

/** Se arma al pedirla: `robots` y `canonical` salen de la configuración del servidor (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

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

/** Títulos que se escriben letra por letra (DEV-20). */
const HERO_TITLE: RevealSegment[] = [{ text: "Aprende a construir con " }, { text: "inteligencia artificial.", accent: true }];
// «Claude Code:» y «De Cero a Experto» en líneas separadas: si no, el título se corta en «Claude Code: De / Cero…».
const COURSE_TITLE: RevealSegment[] = [{ text: COURSE.nameLead }, { text: COURSE.nameAccent, accent: true, breakBefore: true }];
const RESULTS_TITLE: RevealSegment[] = [{ text: "De las ideas a " }, { text: "proyectos reales.", accent: true }];
const METHOD_TITLE: RevealSegment[] = [{ text: "Aprende. Practica. Comprueba. Construye." }];
/** La frase fija de la escena de scroll: el texto aprobado de la metodología (antes, el párrafo de esa sección). */
const STATEMENT: RevealSegment[] = [
  { text: "Aprende mediante ejemplos progresivos.\nComprueba qué funciona y corrige\nlos problemas antes de continuar." },
];

/**
 * Inicio (DEV-05). Orden del prototipo: hero, primera formación, resultados, metodología, [recursos],
 * instructor, FAQ y CTA final. La sección de recursos se omite mientras no haya recursos aprobados (DEV-06).
 * Movimiento (DEV-19, ADR-0019): terminal en el hero e ilustraciones que se dibujan.
 * Scroll (DEV-20, ADR-0020): brillo de cobre que inunda la pantalla, frase fija que se revela con el scroll y títulos
 * letra por letra.
 * Motion Design V2 (DEV-22, ADR-0024): el brillo baja al entrar la formación, la formación se arma, resultados como
 * tres demostraciones (scroll y botones), metodología que evoluciona, instructor con cifras que suben una vez, FAQ con
 * apertura breve y cierre con punto → interfaz.
 */
export default function HomePage() {
  const eyebrow = sectionCounter(2);
  const hasResources = publicCatalog.resources.length > 0;

  return (
    <div className="home-stage mv2-stage">
      <HomeScroll />
      <HomeBridge target="formacion" />
      <TrackView name="home_view" page="home" />
      <Hero
        eyebrow="Academia de inteligencia artificial"
        title={
          <>
            Aprende a construir con <em>inteligencia artificial.</em>
          </>
        }
        description="Desde tus primeros pasos hasta crear aplicaciones, agentes y automatizaciones. Aprende mediante proyectos y en español."
        titleReveal={HERO_TITLE}
        primary={{ href: COURSE.path, label: "Ver la formación" }}
        media={<TerminalSession />}
      />

      <div className="statement">
        <div className="statement-pin">
          <p className="statement-text">
            <RevealText segments={STATEMENT} mode="scroll" srOnly keepShortWords />
          </p>
        </div>
      </div>

      <EditorialSection
        id="formacion"
        tone="dark"
        eyebrow={eyebrow("Primera formación")}
        titleLabel={revealLabel(COURSE_TITLE)}
        title={<RevealText segments={COURSE_TITLE} mode="scroll" keepShortWords />}
      >
        <ProgramAssembly />
      </EditorialSection>

      <EditorialSection
        id="resultados"
        eyebrow={eyebrow("Resultados")}
        titleLabel={revealLabel(RESULTS_TITLE)}
        title={<RevealText segments={RESULTS_TITLE} mode="scroll" keepShortWords />}
      >
        <ResultsDemos />
      </EditorialSection>

      <EditorialSection
        id="metodologia"
        eyebrow={eyebrow("Metodología")}
        titleLabel={revealLabel(METHOD_TITLE)}
        title={<RevealText segments={METHOD_TITLE} mode="scroll" keepShortWords />}
      >
        <MethodScene steps={METHOD_STEPS} />
      </EditorialSection>

      <InstructorScene>
        <InstructorSection
          id={INSTRUCTOR.anchor}
          eyebrow={eyebrow("Instructor")}
          title={INSTRUCTOR.homeTitle}
          bio={INSTRUCTOR.homeBio}
          full
          fade={false}
          countStats
        />
      </InstructorScene>

      <div className="mv2-faq">
        <FaqSection id="preguntas" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" items={faqFor(HOME_FAQ, hasResources)} />
      </div>

      <ClosingScene eyebrow={eyebrow("Próximo paso")} />
    </div>
  );
}
