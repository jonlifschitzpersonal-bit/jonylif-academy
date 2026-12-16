import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { EditorialSection, sectionCounter } from "@/components/sections/EditorialSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { Illustration } from "@/components/art/Illustration";
import { ILLUSTRATIONS } from "@/components/art/illustrations";
import { ButtonLink } from "@/components/ui/Button";
import { Stats } from "@/components/ui/Stats";
import { TextLink } from "@/components/ui/TextLink";
import { COURSE, COURSE_INCLUDES, HOME_FAQ, HOME_RESULTS, PLANNED_STATS, faqFor } from "@/content/academy";
import { DrawIllustration, MethodSteps, PageTransitionDemo, TerminalDemo } from "./motion-demos";
import "./movimiento.css";

/**
 * LABORATORIO LOCAL — PROTOTIPO DE MOVIMIENTO (DEV-19). Solo existe en `next dev`. Replica la portada con las seis
 * ideas aprobadas para revisión del propietario; no cambia el sitio. El marcador lo busca check:artifacts.
 */
const LAB_MARKER = "LAB-LOCAL-NO-PUBLICAR-4C1D";

export const metadata: Metadata = { title: "Laboratorio: movimiento", robots: { index: false, follow: false } };

type Vars = CSSProperties & Record<`--${string}`, string | number>;
const delay = (ms: number): Vars => ({ "--d": `${ms}ms` });

/** Marca numerada de cada idea, para ubicarla al revisar. Visible solo en el laboratorio. */
function Idea({ n, children }: { n: number; children: string }) {
  return (
    <p className="mov-idea">
      <span aria-hidden="true">{n}</span> {children}
    </p>
  );
}

/** Mismos textos que COURSE_INCLUDES y la metodología vigente: no se agrega contenido nuevo. */
const STEPS = [
  { title: "Aprende", text: COURSE_INCLUDES[0]!.text },
  { title: "Practica", text: COURSE_INCLUDES[1]!.text },
  { title: "Comprueba", text: COURSE_INCLUDES[2]!.text },
  { title: "Construye", text: "Proyecto integrador previsto: AI Product Studio." },
];

export default function MovimientoLab() {
  const eyebrow = sectionCounter(2);
  return (
    <div className="mov" data-lab={LAB_MARKER}>
      <aside className="mov-intro wrap" aria-label="Sobre este prototipo">
        <p className="eyebrow">Laboratorio local · Prototipo de movimiento</p>
        <p className="small muted">
          Portada con las seis ideas numeradas. Para ver cómo queda sin animaciones, activá «reducir movimiento» en el
          sistema: todo debe quedar quieto y visible. Volver al <TextLink href="/laboratorio">laboratorio</TextLink>.
        </p>
      </aside>

      {/* 1 + 2: entrada del encabezado y terminal */}
      <section className="section hero" aria-labelledby="hero-title">
        <div className="wrap two">
          <div className="stack">
            <p className="eyebrow enter" style={delay(0)}>
              Academia de inteligencia artificial
            </p>
            <h1 id="hero-title" tabIndex={-1}>
              <span className="enter enter-line" style={delay(90)}>
                Aprende a construir con
              </span>{" "}
              <em className="enter enter-line" style={delay(220)}>
                inteligencia artificial.
              </em>
            </h1>
            <p className="hero-lead enter" style={delay(360)}>
              Desde tus primeros pasos hasta crear aplicaciones, agentes y automatizaciones. Aprende mediante proyectos y
              en español.
            </p>
            <div className="actions enter" style={delay(480)}>
              <ButtonLink href="/laboratorio/movimiento" arrow>
                Ver la formación
              </ButtonLink>
            </div>
            <Idea n={2}>Entrada del encabezado, una sola vez al cargar</Idea>
          </div>
          <div className="stack enter" style={delay(600)}>
            <TerminalDemo />
            <Idea n={1}>Terminal: Claude Code trabajando, con pausa</Idea>
          </div>
        </div>
      </section>

      {/* 4: ilustración que se dibuja */}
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
            <ButtonLink href="/laboratorio/movimiento" arrow>
              Conoce el programa
            </ButtonLink>
          </div>
          <div className="stack">
            <DrawIllustration svg={ILLUSTRATIONS.portadaCurso} framed />
            <Idea n={4}>Las líneas se dibujan una vez al aparecer</Idea>
          </div>
        </div>
      </EditorialSection>

      {/* 5: respuesta al mouse en tarjetas */}
      <EditorialSection
        id="resultados"
        eyebrow={eyebrow("Resultados")}
        title={
          <>
            De las ideas a <em>proyectos reales.</em>
          </>
        }
      >
        <ul className="cards">
          {HOME_RESULTS.map((f) => (
            <li key={f.title} className="card">
              {f.art ? <Illustration name={f.art} framed /> : null}
              <h3>{f.title}</h3>
              <p className="muted">{f.text}</p>
            </li>
          ))}
        </ul>
        <Idea n={5}>Pasá el mouse por tarjetas, botones y enlaces; navegá con Tab para ver el foco</Idea>
      </EditorialSection>

      {/* 3: metodología en ciclo */}
      <EditorialSection id="metodologia" eyebrow={eyebrow("Metodología")} title="Aprende. Practica. Comprueba. Construye.">
        <div className="two">
          <DrawIllustration svg={ILLUSTRATIONS.reservas} framed />
          <div className="stack">
            <MethodSteps steps={STEPS} />
            <Idea n={3}>Los cuatro pasos se iluminan en ciclo, con pausa</Idea>
          </div>
        </div>
      </EditorialSection>

      {/* 6: cambio de página */}
      <EditorialSection id="transicion" eyebrow={eyebrow("Navegación")} title="Cambio de página">
        <div className="two">
          <p className="muted">
            En el sitio, el fundido se aplica al navegar entre páginas. Acá se simula dentro de un marco para poder
            probarlo sin cambiar la configuración del sitio.
          </p>
          <div className="stack">
            <PageTransitionDemo />
            <Idea n={6}>Fundido suave al pasar de una página a otra</Idea>
          </div>
        </div>
      </EditorialSection>

      <FaqSection id="preguntas" eyebrow={eyebrow("FAQ")} title="Preguntas frecuentes" items={faqFor(HOME_FAQ, false)} />
    </div>
  );
}
