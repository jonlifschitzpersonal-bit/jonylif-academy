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

/**
 * PROTOTIPO LOCAL de Motion Design V2 (DEV-22, ADR-0024). Solo existe en `next dev` (pageExtensions "dev.tsx").
 * Es la portada con las escenas nuevas en su lugar: hero y frase fija sin cambios; formación que se arma, tres demos
 * de resultados, metodología que evoluciona, instructor con cifras, FAQ con apertura breve y cierre.
 * La portada real (src/app/page.tsx) no cambia hasta que el propietario apruebe este prototipo.
 * Marcador para check:artifacts: LAB-LOCAL-NO-PUBLICAR-4C1D.
 */
const LAB_MARKER = "LAB-LOCAL-NO-PUBLICAR-4C1D";

export const metadata: Metadata = { title: "Laboratorio · Motion Design V2", robots: { index: false, follow: false } };

const METHOD_STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

const HERO_TITLE: RevealSegment[] = [{ text: "Aprende a construir con " }, { text: "inteligencia artificial.", accent: true }];
const COURSE_TITLE: RevealSegment[] = [{ text: COURSE.nameLead }, { text: COURSE.nameAccent, accent: true, breakBefore: true }];
const RESULTS_TITLE: RevealSegment[] = [{ text: "De las ideas a " }, { text: "proyectos reales.", accent: true }];
const METHOD_TITLE: RevealSegment[] = [{ text: "Aprende. Practica. Comprueba. Construye." }];
const STATEMENT: RevealSegment[] = [
  { text: "Aprende mediante ejemplos progresivos.\nComprueba qué funciona y corrige\nlos problemas antes de continuar." },
];

export default function MotionV2LabPage() {
  const eyebrow = sectionCounter(2);
  const hasResources = publicCatalog.resources.length > 0;

  return (
    <div className="home-stage mv2-stage">
      <HomeScroll />
      <HomeBridge target="formacion" />
      <p className="wrap small mv2-lab-note" data-lab-marker={LAB_MARKER}>
        Laboratorio local · {LAB_MARKER} · prototipo de Motion Design V2
      </p>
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
