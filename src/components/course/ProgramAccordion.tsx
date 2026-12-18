import { Accordion } from "@/components/ui/Accordion";
import { PROGRAM, levelStart } from "@/content/academy";
import { keepShortWords } from "@/content/typography";
import { ProgramToggle } from "./ProgramToggle";

/**
 * Programa por niveles. La lista de cada nivel continúa la numeración global (1–11 = M01–M11),
 * así el número que se ve coincide con el del módulo.
 */
export function ProgramAccordion() {
  const items = PROGRAM.map((level, index) => {
    const start = levelStart(index);
    return {
      id: level.id,
      title: (
        <>
          Nivel {level.number} — {keepShortWords(level.title)}{" "}
          <span className="curriculum-count">({level.modules.length} módulos)</span>
        </>
      ),
      content: (
        <ol start={start}>
          {level.modules.map((m) => (
            <li key={m.id}>{m.title}</li>
          ))}
        </ol>
      ),
    };
  });

  return (
    <div className="stack">
      <div className="actions curriculum">
        <ProgramToggle targetId="programa-niveles" />
      </div>
      <div id="programa-niveles" className="curriculum">
        <Accordion items={items} />
      </div>
    </div>
  );
}
