import { Illustration } from "@/components/art/Illustration";
import type { Feature } from "@/content/academy";

/** Tres tarjetas editoriales con ilustración, título y texto. */
export function FeatureCards({ items }: { items: Feature[] }) {
  return (
    <ul className="cards">
      {items.map((f) => (
        <li key={f.title} className="card">
          {f.art ? <Illustration name={f.art} framed /> : null}
          <h3>{f.title}</h3>
          <p className="muted">{f.text}</p>
        </li>
      ))}
    </ul>
  );
}
