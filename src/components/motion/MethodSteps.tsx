import type { CSSProperties } from "react";

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export type MethodStep = { title: string; text: string };

/**
 * Pasos de la metodología (DEV-19; DEV-20, ADR-0020): avanzan con el scroll. HomeScroll marca cada paso con
 * `data-state` y `--fill`. Como lo mueve la persona al bajar, no hay reproducción automática ni pausa. En reposo
 * (sin JS o con «reducir movimiento») es una lista normal, sin ningún paso destacado.
 */
export function MethodSteps({ steps }: { steps: MethodStep[] }) {
  return (
    <div className="method">
      <ol className="method-list">
        {steps.map((s, i) => (
          <li key={s.title} className="method-step" style={{ "--i": i } as Vars}>
            <span className="method-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="method-title">{s.title}</h3>
            <p className="muted">{s.text}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
