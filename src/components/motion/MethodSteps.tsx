"use client";

import { type CSSProperties, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export type MethodStep = { title: string; text: string };

/**
 * Pasos de la metodología que se iluminan en ciclo (DEV-19, ADR-0019): tres vueltas, con pausa (WCAG 2.2.2), y se
 * detienen con el mouse encima o con el foco adentro. En reposo es una lista normal, sin ningún paso destacado.
 */
export function MethodSteps({ steps }: { steps: MethodStep[] }) {
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  return (
    <div className="method" data-paused={paused ? "true" : undefined}>
      <ol className="method-list">
        {steps.map((s, i) => (
          <li key={s.title} className="method-step" style={{ "--i": i, "--n": steps.length } as Vars}>
            <span className="method-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="method-title">{s.title}</h3>
            <p className="muted">{s.text}</p>
          </li>
        ))}
      </ol>
      {reduced ? null : (
        <button type="button" className="motion-ctl method-ctl" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {paused ? "Reanudar animación" : "Pausar animación"}
        </button>
      )}
    </div>
  );
}
