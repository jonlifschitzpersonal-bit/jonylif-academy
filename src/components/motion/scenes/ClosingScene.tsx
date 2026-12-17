"use client";

import Link from "next/link";
import { useRef } from "react";
import { COURSE } from "@/content/academy";
import { RevealText, revealLabel, type RevealSegment } from "../RevealText";
import { useScene } from "../scene";

const TITLE: RevealSegment[] = [{ text: "Todo empieza con " }, { text: "una idea.", accent: true }];

const GRID_X = [60, 120, 180, 240, 300, 360, 420, 480, 540];
const GRID_Y = [50, 100, 150, 200, 250];
const NODES = [
  [300, 55],
  [395, 150],
  [300, 245],
  [205, 150],
] as const;

/** Punto → anillos → retícula y nodos → una interfaz. Decorativo: el título y el botón dicen lo que importa. */
function ClosingArt() {
  return (
    <svg className="mv2-close-art" viewBox="0 0 600 300" aria-hidden="true" focusable="false">
      <g className="mv2-close-grid">
        {GRID_X.map((x) => (
          <path key={`x${x}`} d={`M${x} 10V290`} pathLength={1} />
        ))}
        {GRID_Y.map((y) => (
          <path key={`y${y}`} d={`M10 ${y}H590`} pathLength={1} />
        ))}
      </g>
      <g className="mv2-close-rings">
        <circle cx="300" cy="150" r="34" />
        <circle cx="300" cy="150" r="64" />
        <circle cx="300" cy="150" r="95" />
      </g>
      <g className="mv2-close-links">
        {NODES.map(([x, y], i) => {
          const [nx, ny] = NODES[(i + 1) % NODES.length]!;
          return <path key={`l${x}-${y}`} d={`M${x} ${y}L${nx} ${ny}`} pathLength={1} />;
        })}
      </g>
      <g className="mv2-close-nodes">
        {NODES.map(([x, y]) => (
          <rect key={`n${x}-${y}`} x={x - 7} y={y - 7} width="14" height="14" rx="3" />
        ))}
      </g>
      <g className="mv2-close-ui">
        <rect className="mv2-close-frame mv2-close-window" x="190" y="78" width="220" height="144" rx="6" pathLength={1} />
        <path className="mv2-close-frame" d="M190 100H410" pathLength={1} />
        <rect className="mv2-close-block" x="206" y="116" width="96" height="10" rx="2" />
        <rect className="mv2-close-block" x="206" y="136" width="188" height="34" rx="3" />
        <rect className="mv2-close-block is-accent" x="206" y="184" width="92" height="22" rx="3" />
      </g>
      <circle className="mv2-close-dot" cx="300" cy="150" r="7" />
    </svg>
  );
}

/**
 * Próximo paso: cierre a la altura del hero (DEV-22, ADR-0024; PDF Motion Design V2 §10). Superficie oscura,
 * retícula y cobre de la marca; sin brillo nuevo (sería otra excepción de marca, ADR-0020).
 * - Con el scroll: un punto se expande en anillos, aparecen retícula y nodos y se dibuja una interfaz.
 * - El botón va siempre a la formación. Con puntero fino, su contenido sigue apenas al mouse (magnetismo leve): se
 *   mueve el texto, nunca el área donde se hace clic. En táctil o con «reducir movimiento», quieto.
 * - Reposo (sin JS o «reducir movimiento»): la composición final completa.
 */
export function ClosingScene({ eyebrow }: { eyebrow: string }) {
  const ref = useRef<HTMLElement>(null);

  useScene(ref, ({ root, mode, gsap, t }) => {
    if (mode === "reduced") return;
    const q = (s: string) => root.querySelectorAll<SVGElement>(s);
    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: root, start: "top 85%", end: mode === "desktop" ? "center 45%" : "bottom 70%", scrub: 0.6 },
    });
    tl.from(q(".mv2-close-dot"), { scale: 0, transformOrigin: "50% 50%", duration: 0.12 }, 0)
      .from(q(".mv2-close-rings circle"), { scale: 0, opacity: 0, transformOrigin: "50% 50%", stagger: 0.06, duration: 0.25 }, 0.08)
      .from(q(".mv2-close-grid path"), { strokeDashoffset: 1, stagger: 0.01, duration: 0.25 }, 0.3)
      .from(q(".mv2-close-links path"), { strokeDashoffset: 1, duration: 0.15 }, 0.42)
      .from(q(".mv2-close-nodes rect"), { scale: 0, transformOrigin: "50% 50%", stagger: 0.03, duration: 0.12 }, 0.45)
      .to(q(".mv2-close-rings"), { opacity: 0.35, duration: 0.2 }, 0.6)
      .from(q(".mv2-close-window"), { fillOpacity: 0, duration: 0.12 }, 0.6)
      .from(q(".mv2-close-frame"), { strokeDashoffset: 1, duration: 0.2 }, 0.62)
      .from(q(".mv2-close-block"), { opacity: 0, y: 6, stagger: 0.04, duration: 0.14 }, 0.78);

    const link = root.querySelector<HTMLElement>(".mv2-magnet");
    const inner = link?.querySelector<HTMLElement>(".mv2-magnet-inner");
    if (!link || !inner || !window.matchMedia("(pointer: fine)").matches) return;
    const toX = gsap.quickTo(inner, "x", { duration: t.component, ease: t.easeOut });
    const toY = gsap.quickTo(inner, "y", { duration: t.component, ease: t.easeOut });
    const move = (e: PointerEvent) => {
      const r = link.getBoundingClientRect();
      toX(((e.clientX - r.left) / r.width - 0.5) * 10);
      toY(((e.clientY - r.top) / r.height - 0.5) * 6);
    };
    const leave = () => {
      toX(0);
      toY(0);
    };
    link.addEventListener("pointermove", move);
    link.addEventListener("pointerleave", leave);
    return () => {
      link.removeEventListener("pointermove", move);
      link.removeEventListener("pointerleave", leave);
    };
  });

  return (
    <section ref={ref} id="proximo-paso" aria-labelledby="proximo-paso-titulo" className="section dark mv2-close">
      <div className="wrap stack">
        <ClosingArt />
        <div className="stack mv2-close-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id="proximo-paso-titulo" aria-label={revealLabel(TITLE)}>
            <RevealText segments={TITLE} mode="scroll" keepShortWords />
          </h2>
          <div className="actions">
            <Link href={COURSE.path} className="btn mv2-magnet">
              <span className="mv2-magnet-inner">
                Ver la formación{" "}
                <span className="btn-icon" aria-hidden="true">
                  ↗
                </span>
              </span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
