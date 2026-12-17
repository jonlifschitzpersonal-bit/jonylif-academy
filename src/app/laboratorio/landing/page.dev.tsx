import type { Metadata } from "next";
import { HomeScroll } from "@/components/motion/HomeScroll";
import { RevealText, type RevealSegment } from "@/components/motion/RevealText";
import { TerminalSession } from "@/components/motion/TerminalSession";
import { DirectionA } from "@/components/landing-lab/DirectionA";
import { DirectionB } from "@/components/landing-lab/DirectionB";
import { DirectionC } from "@/components/landing-lab/DirectionC";
import { sectionCounter } from "@/components/sections/EditorialSection";
import { Hero } from "@/components/sections/Hero";
import { COURSE, HOME_FAQ, faqFor } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";

/**
 * LABORATORIO LOCAL de DEV-23: tres direcciones para la landing después del hero y la frase fija, hechas con
 * Taste Skill y UI UX Pro Max (ADR-0025). Solo existe en `next dev` (pageExtensions "dev.tsx").
 * El hero, el brillo y la frase fija son los reales y no cambian. La portada (src/app/page.tsx) no se toca hasta que
 * el propietario elija.
 * Marcador para check:artifacts: LAB-LOCAL-NO-PUBLICAR-4C1D.
 */
const LAB_MARKER = "LAB-LOCAL-NO-PUBLICAR-4C1D";

export const metadata: Metadata = { title: "Laboratorio · Landing DEV-23", robots: { index: false, follow: false } };

const DIRECTIONS = {
  a: { name: "A · Índice", View: DirectionA },
  b: { name: "B · Producto", View: DirectionB },
  c: { name: "C · Recorrido", View: DirectionC },
} as const;
type Key = keyof typeof DIRECTIONS;

const HERO_TITLE: RevealSegment[] = [{ text: "Aprende a construir con " }, { text: "inteligencia artificial.", accent: true }];
const STATEMENT: RevealSegment[] = [
  { text: "Aprende mediante ejemplos progresivos.\nComprueba qué funciona y corrige\nlos problemas antes de continuar." },
];

export default async function LandingLabPage({ searchParams }: { searchParams: Promise<{ d?: string }> }) {
  const { d } = await searchParams;
  const key: Key = d === "b" || d === "c" ? d : "a";
  const { View } = DIRECTIONS[key];
  const faq = faqFor(HOME_FAQ, publicCatalog.resources.length > 0);

  return (
    <div className="home-stage ll-stage" data-direction={key}>
      <HomeScroll />
      <nav className="ll-switch" aria-label="Direcciones del laboratorio" data-lab-marker={LAB_MARKER}>
        <span className="ll-switch-label">Laboratorio local</span>
        {(Object.keys(DIRECTIONS) as Key[]).map((k) => (
          <a key={k} href={`?d=${k}`} aria-current={k === key ? "page" : undefined}>
            {DIRECTIONS[k].name}
          </a>
        ))}
      </nav>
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

      <View eyebrow={sectionCounter(2)} faq={faq} />
    </div>
  );
}
