"use client";

import { useRef } from "react";
import { ILLUSTRATIONS } from "@/components/art/illustrations";
import { ButtonLink } from "@/components/ui/Button";
import { Stats } from "@/components/ui/Stats";
import { COURSE, PLANNED_STATS } from "@/content/academy";
import { useScene } from "../scene";

/**
 * Primera formación: «el programa se construye» (DEV-22, ADR-0024; PDF Motion Design V2 §04).
 * La ilustración `portadaCurso` tiene tres bloques isométricos (`svg > g`): base, medio y cima.
 * - 0–25 %: la retícula aparece y los bloques están separados, con profundidad.
 * - 25–65 %: cada bloque se desplaza por su lado y se marcan 4 → 11 → 55 (magnitudes del programa; los bloques no
 *   son los niveles).
 * - 65–100 %: los bloques se rearman y el texto queda estable con «Conoce el programa».
 * Escritorio: la escena queda fija (sticky) unas dos pantallas. Móvil: bloque normal que se arma al pasar.
 * Reposo (sin JS o «reducir movimiento»): la ilustración armada y las cifras sin marcar.
 */
export function ProgramAssembly() {
  const ref = useRef<HTMLDivElement>(null);

  useScene(ref, ({ root, mode, gsap, t }) => {
    if (mode === "reduced") return;
    const layers = [...root.querySelectorAll<SVGGElement>(".mv2-program-art svg > g")];
    const grid = root.querySelectorAll<SVGPathElement>(".mv2-program-art svg > path");
    const stats = [...root.querySelectorAll<HTMLElement>(".stats > div")];
    if (layers.length !== 3) return;

    // Posición armada de cada bloque (la del SVG) y cuánto se separa: base abajo, cima arriba.
    const home = layers.map((g) => ({ x: Number(gsap.getProperty(g, "x")), y: Number(gsap.getProperty(g, "y")) }));
    const lift = mode === "desktop" ? [12, -4, -14] : [8, -3, -10];
    const drift = mode === "desktop" ? [-44, 34, 92] : [-24, 18, 52];

    const mark = (p: number) => {
      const on = p < 0.25 ? -1 : p < 0.38 ? 0 : p < 0.51 ? 1 : p < 0.65 ? 2 : -1;
      stats.forEach((s, i) => {
        if (on === i) s.dataset.on = "true";
        else delete s.dataset.on;
      });
    };

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: root,
        start: mode === "desktop" ? "top top" : "top 80%",
        end: mode === "desktop" ? "bottom bottom" : "bottom 45%",
        scrub: 0.6,
        onUpdate: (self) => mark(self.progress),
      },
    });
    tl.fromTo(grid, { opacity: 0.25 }, { opacity: 1, duration: 0.25 }, 0)
      .fromTo(layers, { y: (i: number) => home[i]!.y + lift[i]! }, { y: (i: number) => home[i]!.y + lift[i]!, duration: 0.25 }, 0)
      .to(layers, { x: (i: number) => home[i]!.x + drift[i]!, duration: 0.4, ease: t.easeInOut, stagger: 0.04 }, 0.25)
      .to(layers, { x: (i: number) => home[i]!.x, y: (i: number) => home[i]!.y, duration: 0.33, ease: t.easeInOut }, 0.65);

    return () => stats.forEach((s) => delete s.dataset.on);
  });

  return (
    <div ref={ref} className="mv2-program">
      <div className="mv2-program-stage two">
        <div className="stack">
          <p>{COURSE.subtitle}</p>
          <Stats items={PLANNED_STATS} label="Programa previsto" />
          <ButtonLink href={`${COURSE.path}#${COURSE.programAnchor}`} arrow>
            Conoce el programa
          </ButtonLink>
        </div>
        <div className="art art-framed mv2-program-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ILLUSTRATIONS.portadaCurso }} />
      </div>
    </div>
  );
}
