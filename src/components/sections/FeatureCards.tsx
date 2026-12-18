import { WindowScene } from "@/components/art/TerminalWindow";
import { SCENES } from "@/components/art/scenes";
import { keepShortWords } from "@/content/typography";
import type { Feature } from "@/content/academy";

/** Tres tarjetas con su ventana oscura, título y texto, en orden cian, amarillo y coral (ADR-0027). */
export function FeatureCards({ items }: { items: Feature[] }) {
  return (
    <ul className="cards">
      {items.map((f) => (
        <li key={f.title} className="card" data-hue={SCENES[f.scene].hue}>
          <WindowScene scene={f.scene} decorative />
          <h3>{keepShortWords(f.title)}</h3>
          <p className="muted">{f.text}</p>
        </li>
      ))}
    </ul>
  );
}
