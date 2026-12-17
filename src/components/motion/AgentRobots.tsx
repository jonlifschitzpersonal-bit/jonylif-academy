"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "./useReducedMotion";

/**
 * Equipo de agentes como robotitos (DEV-20, ADR-0020; excepción de marca aprobada por el propietario).
 * Product, UX, UI y Critic se pasan una tarea (la ficha de cobre) y Critic la aprueba. La escena dura menos de 5 s
 * (no necesita pausa: WCAG 2.2.2) y se repite al pasar el mouse. Arranca al entrar en pantalla.
 * Decorativa (aria-hidden): el texto de la tarjeta dice lo mismo. En reposo, sin JS o con «reducir movimiento»,
 * es la escena final quieta: la tarea aprobada junto a Critic.
 * Colores con clases (tokens en components.css): sin hex en el componente.
 */

export const ROBOTS = [
  { x: 54, label: "Product" },
  { x: 138, label: "UX" },
  { x: 222, label: "UI" },
  { x: 306, label: "Critic" },
] as const;

export function Robot({ x, label, i }: { x: number; label: string; i: number }) {
  return (
    <g className={`bot bot-${i}`} transform={`translate(${x} 0)`}>
      <g className="bot-body">
        <line className="bot-line" x1="0" y1="52" x2="0" y2="40" />
        <circle className="bot-light" cx="0" cy="37" r="4" />
        <rect className="bot-head" x="-24" y="52" width="48" height="38" rx="9" />
        <rect className="bot-face" x="-17" y="59" width="34" height="22" rx="5" />
        <g className="bot-eyes">
          <rect className="bot-eye" x="-10" y="65" width="6" height="8" rx="3" />
          <rect className="bot-eye" x="4" y="65" width="6" height="8" rx="3" />
        </g>
        <rect className="bot-torso" x="-19" y="94" width="38" height="32" rx="7" />
        <circle className="bot-chest" cx="0" cy="110" r="5" />
        <line className="bot-arm bot-arm-l" x1="-19" y1="102" x2="-29" y2="116" />
        <line className="bot-arm bot-arm-r" x1="19" y1="102" x2="29" y2="116" />
      </g>
      <text className="bot-label svg-sans" x="0" y="150" textAnchor="middle">
        {label}
      </text>
    </g>
  );
}

export function AgentRobots() {
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          setPlaying(true);
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const replay = () => {
    if (prefersReducedMotion()) return;
    setPlaying(true);
    setRun((r) => r + 1);
  };

  return (
    <div ref={ref} className="art art-framed robots" aria-hidden="true" onMouseEnter={replay}>
      <svg key={run} className={playing ? "robots-svg play" : "robots-svg"} viewBox="0 0 360 215" focusable="false">
        <rect className="robots-bg" width="360" height="215" />
        <line className="robots-wire" x1="54" y1="176" x2="306" y2="176" />
        {ROBOTS.map((r) => (
          <circle key={r.label} className="robots-node" cx={r.x} cy="176" r="3" />
        ))}
        {ROBOTS.map((r, i) => (
          <Robot key={r.label} x={r.x} label={r.label} i={i} />
        ))}
        <g className="robots-task">
          <rect x="-9" y="-9" width="18" height="18" rx="4" />
        </g>
        <g className="robots-check" transform="translate(306 24)">
          <circle r="11" />
          <path d="M-5 0.5 -1.5 4 5 -3.5" />
        </g>
      </svg>
    </div>
  );
}
