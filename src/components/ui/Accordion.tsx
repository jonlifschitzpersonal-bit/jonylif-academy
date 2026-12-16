import { keepShortWords } from "@/content/typography";
import type { ReactNode } from "react";

export type AccordionItem = { id: string; title: ReactNode; content: ReactNode; initiallyOpen?: boolean };

/**
 * Acordeón con details/summary nativos: teclado (Enter/Espacio), estado expandido
 * anunciado por el navegador y funciona sin JavaScript.
 */
export function Accordion({ items, headingLevel = 3 }: { items: AccordionItem[]; headingLevel?: 2 | 3 | 4 }) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="accordion">
      {items.map((item) => (
        <details key={item.id} id={item.id} open={item.initiallyOpen}>
          <summary>
            <Heading className="accordion-title">
              {typeof item.title === "string" ? keepShortWords(item.title) : item.title}
            </Heading>
          </summary>
          <div className="accordion-body">{item.content}</div>
        </details>
      ))}
    </div>
  );
}
