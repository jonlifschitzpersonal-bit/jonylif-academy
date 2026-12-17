import type { Metadata } from "next";
import { TrackView } from "@/components/analytics/TrackView";
import { HomeSections } from "@/components/home/HomeSections";
import { HomeScroll } from "@/components/motion/HomeScroll";
import { RevealText, type RevealSegment } from "@/components/motion/RevealText";
import { TerminalSession } from "@/components/motion/TerminalSession";
import { sectionCounter } from "@/components/sections/EditorialSection";
import { Hero } from "@/components/sections/Hero";
import { COURSE, HOME_FAQ, faqFor } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";
import { canonical } from "@/server/site";

/** Se arma al pedirla: `robots` y `canonical` salen de la configuración del servidor (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "jonylif academy — Aprende a construir con inteligencia artificial" },
  description:
    "Academia de inteligencia artificial en español. Primera formación en preparación: Claude Code: De Cero a Experto.",
  ...canonical("/"),
};

/** Título del hero, que se escribe letra por letra (DEV-20). */
const HERO_TITLE: RevealSegment[] = [{ text: "Aprende a construir con " }, { text: "inteligencia artificial.", accent: true }];
/** La frase fija de la escena de scroll: el texto aprobado de la metodología. */
const STATEMENT: RevealSegment[] = [
  { text: "Aprende mediante ejemplos progresivos.\nComprueba qué funciona y corrige\nlos problemas antes de continuar." },
];

/**
 * Inicio. El hero (terminal, DEV-19), el brillo de cobre y la frase fija que se revela con el scroll (DEV-20,
 * ADR-0020) son los que el propietario aprobó. Lo que sigue es la dirección A de DEV-23 (ADR-0025): formación con
 * números grandes, programa como índice, metodología, resultados, instructor, FAQ y cierre, sin ilustraciones y sin
 * nada que aparezca al bajar. La sección de recursos se omite mientras no haya recursos aprobados (DEV-06).
 */
export default function HomePage() {
  const hasResources = publicCatalog.resources.length > 0;

  return (
    <div className="home-stage">
      <HomeScroll />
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

      <HomeSections eyebrow={sectionCounter(2)} faq={faqFor(HOME_FAQ, hasResources)} />
    </div>
  );
}
