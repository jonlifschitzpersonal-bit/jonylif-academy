import type { ReactNode } from "react";
import { EditorialSection, sectionCounter } from "@/components/sections/EditorialSection";
import { FaqSection } from "@/components/sections/FaqSection";
import { Hero } from "@/components/sections/Hero";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Stats } from "@/components/ui/Stats";
import { PROGRAM } from "@/content/academy";
import type { PublicResource } from "@/domain/catalog/schema";
import { ResourceCover } from "./ResourceCover";

const FAQ_BASE = [
  { id: "faq-gratuita", question: "¿Es gratuita?", answer: "Sí, la guía es un recurso gratuito." },
  { id: "faq-curso", question: "¿Necesito apuntarme al curso?", answer: "No. La lista de espera y la guía son independientes." },
];
const FAQ_DELIVERY_OPEN =
  "Te enviaremos un enlace para confirmar tu correo. Al confirmarlo, podrás abrir la guía digital y descargar el PDF durante unos minutos; si el acceso vence, pides otro enlace sin volver a registrarte.";
const FAQ_DELIVERY_CLOSED = "El flujo de entrega se habilitará una vez probado y aprobado.";

/**
 * Roadmap (R00), página especial (DEV-06). Solo se renderiza si R00 está publicado. El mapa de niveles se
 * consulta libremente; la guía completa se solicita con `requestForm` (DEV-09), presente solo si la captación
 * del roadmap y su entrega (DEV-11) están abiertas. Sin él, panel informativo.
 */
export function RoadmapView({
  resource,
  cover,
  basePath,
  requestForm,
}: {
  resource: PublicResource;
  cover: string | null;
  basePath: `/${string}`;
  requestForm?: ReactNode;
}) {
  const eyebrow = sectionCounter(2);
  // La respuesta describe la entrega real solo si el formulario está abierto (DEV-11): nunca promete lo que no hay.
  const faq = [
    ...FAQ_BASE,
    { id: "faq-entrega", question: "¿Cómo recibiré la guía?", answer: requestForm ? FAQ_DELIVERY_OPEN : FAQ_DELIVERY_CLOSED },
  ];
  const totalModules = PROGRAM.reduce((n, l) => n + l.modules.length, 0);

  return (
    <>
      <div className="wrap">
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Recursos gratuitos", href: basePath }, { label: "Roadmap" }]} />
      </div>

      <Hero
        eyebrow={`${resource.id} / Guía gratuita`}
        title={resource.title}
        description={resource.description}
        primary={{ href: `${basePath}/roadmap#mapa`, label: "Ver mapa de aprendizaje" }}
        art={<ResourceCover id={resource.id} src={cover} />}
      >
        <Stats
          items={[
            { value: String(PROGRAM.length).padStart(2, "0"), label: "Niveles" },
            { value: String(totalModules).padStart(2, "0"), label: "Etapas" },
          ]}
          label="Contenido de la guía"
        />
      </Hero>

      <EditorialSection id="mapa" eyebrow={eyebrow("Mapa visible")} title="Tu recorrido de aprendizaje">
        <ol className="level-map">
          {PROGRAM.map((level) => (
            <li key={level.id} className="level-step">
              <span className="level-number" aria-hidden="true">
                {level.number}
              </span>
              <h3>
                <span className="sr-only">Nivel {level.number}: </span>
                {level.title}
              </h3>
              <p className="small muted">{level.modules.map((m) => m.title).join(" · ")}</p>
            </li>
          ))}
        </ol>
      </EditorialSection>

      <EditorialSection id="formatos" eyebrow={eyebrow("Qué incluye")} title="Dos formas de aprender">
        <div className="stack">
          <p>{resource.outcome}</p>
          <p className="muted">{resource.requirements}</p>
        </div>
      </EditorialSection>

      <EditorialSection id="obtener" tone="dark" eyebrow={eyebrow("Obtener la guía")} title="Llévate el recorrido completo">
        <div className="two">
          <p>La lista de espera del curso es independiente de esta guía.</p>
          {requestForm ?? (
            <div className="panel">
              <p className="eyebrow">Paso siguiente</p>
              <h3>Entrega de la guía en preparación</h3>
              <p>
                La guía completa todavía no se puede solicitar. Mientras tanto, puedes consultar el mapa de aprendizaje en
                esta página.
              </p>
            </div>
          )}
        </div>
      </EditorialSection>

      <FaqSection id="preguntas" eyebrow={eyebrow("FAQ")} title="Antes de descargar" items={faq} />
    </>
  );
}
