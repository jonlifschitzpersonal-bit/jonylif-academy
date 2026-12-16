import { Illustration } from "@/components/art/Illustration";
import { keepShortWords } from "@/content/typography";
import { AgentRobots } from "@/components/motion/AgentRobots";
import type { Feature } from "@/content/academy";

/**
 * Tres tarjetas editoriales con ilustración, título y texto. La de agentes muestra los robotitos animados (DEV-20).
 * `fade`: aparecen al entrar en pantalla (lo maneja HomeScroll en la portada).
 */
export function FeatureCards({ items, fade = false }: { items: Feature[]; fade?: boolean }) {
  return (
    <ul className="cards">
      {items.map((f, i) => (
        <li key={f.title} className="card" data-fade={fade ? "" : undefined} style={fade ? { transitionDelay: `${i * 90}ms` } : undefined}>
          {f.art === "agentes" ? <AgentRobots /> : f.art ? <Illustration name={f.art} framed /> : null}
          <h3>{keepShortWords(f.title)}</h3>
          <p className="muted">{f.text}</p>
        </li>
      ))}
    </ul>
  );
}
