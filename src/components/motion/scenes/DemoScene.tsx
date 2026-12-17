"use client";

import { useCallback, useEffect, useRef, useState, type ComponentType } from "react";
import { keepShortWords } from "@/content/typography";
import { prefersReducedMotion } from "../useReducedMotion";
import { stepAt, useHydrated, useScene } from "../scene";

export type DemoStep = { label: string; detail: string };

export type DemoApi = {
  step: number;
  /** Ir a un paso a mano (botones de la demo). Deja de seguir al scroll y anuncia el paso. */
  go: (step: number, message?: string) => void;
};

/**
 * Escena de demostración de Resultados (DEV-22, ADR-0024): texto fijo a la izquierda y visual que evoluciona.
 *
 * - **Scroll:** en escritorio la escena mide unas dos pantallas y el contenido queda fijo (sticky) mientras el scroll
 *   recorre los pasos; en móvil es un bloque normal y los pasos avanzan mientras pasa por la pantalla.
 * - **Botones:** «Paso anterior», «Paso siguiente» y «Repetir» (reproduce los pasos en menos de 5 s, WCAG 2.2.2). Al
 *   usarlos, la demo deja de seguir al scroll y cada cambio se anuncia en una región `aria-live`.
 * - **Reposo:** sin JavaScript o con «reducir movimiento» se ve el último paso, con la lista completa. Los botones
 *   se muestran solo con JavaScript (sin él no harían nada).
 * - Los estados se dicen con texto e ícono, no solo con color. Nada sale a la red: es una demostración.
 */
export function DemoScene({
  id,
  index,
  title,
  text,
  steps,
  visual: Visual,
}: {
  id: string;
  index: string;
  title: string;
  text: string;
  steps: readonly DemoStep[];
  /** El visual de la demo; recibe el paso y `go` para sus propios botones. */
  visual: ComponentType<DemoApi>;
}) {
  const ref = useRef<HTMLElement>(null);
  const last = steps.length - 1;
  const [step, setStep] = useState(last);
  const ready = useHydrated();
  const [message, setMessage] = useState("");
  const manual = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useScene(ref, ({ root, mode, ScrollTrigger }) => {
    if (mode === "reduced") return;
    const st = ScrollTrigger.create({
      trigger: root,
      start: mode === "desktop" ? "top top" : "top 75%",
      end: mode === "desktop" ? "bottom bottom" : "bottom 55%",
      onUpdate: (self) => {
        if (!manual.current) setStep(stepAt(self.progress, steps.length));
      },
    });
    // Si la escena ya quedó atrás (recarga a mitad de página), arranca en el paso que corresponde, no en el primero.
    if (!manual.current) setStep(stepAt(st.progress, steps.length));
  });

  const announce = useCallback(
    (n: number, extra?: string) => {
      const s = steps[n]!;
      setMessage(`Paso ${n + 1} de ${steps.length}: ${s.label}. ${extra ?? s.detail}`);
    },
    [steps],
  );

  const go = useCallback(
    (n: number, extra?: string) => {
      window.clearTimeout(timer.current);
      manual.current = true;
      const next = Math.max(0, Math.min(last, n));
      setStep(next);
      announce(next, extra);
    },
    [announce, last],
  );

  const replay = () => {
    window.clearTimeout(timer.current);
    manual.current = true;
    setStep(0);
    announce(0);
    if (prefersReducedMotion()) return;
    // Reproduce los pasos solos, en menos de 5 s en total; el anuncio final es el del último paso.
    const every = Math.min(900, 4500 / steps.length);
    let n = 0;
    const tick = () => {
      n += 1;
      setStep(n);
      if (n === last) announce(n);
      else timer.current = window.setTimeout(tick, every);
    };
    timer.current = window.setTimeout(tick, every);
  };

  const titleId = `${id}-titulo`;
  return (
    <section ref={ref} id={id} className="mv2-demo" aria-labelledby={titleId}>
      <div className="mv2-demo-stage">
        <div className="mv2-demo-head stack">
          <p className="mv2-demo-index" aria-hidden="true">
            {index}
          </p>
          <h3 id={titleId}>{keepShortWords(title)}</h3>
          <p className="muted">{text}</p>
        </div>
        <div className="mv2-demo-visual" data-step={step}>
          <Visual step={step} go={go} />
        </div>
        <div className="mv2-demo-steps stack">
          <ol className="mv2-steps">
            {steps.map((s, i) => {
              const state = i < step ? "done" : i === step ? "active" : "pending";
              return (
                <li key={`${i}-${s.label}`} data-state={state} aria-current={i === step ? "step" : undefined}>
                  <span className="mv2-step-icon" aria-hidden="true">
                    {state === "done" ? "✓" : state === "active" ? "●" : "○"}
                  </span>
                  <span>
                    <b>{s.label}</b> <span className="muted">{s.detail}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="mv2-demo-controls" data-ready={ready ? "true" : undefined}>
            <button type="button" className="motion-ctl" onClick={() => go(step - 1)} disabled={!ready || step === 0}>
              Paso anterior
            </button>
            <button type="button" className="motion-ctl" onClick={() => go(step + 1)} disabled={!ready || step === last}>
              Paso siguiente
            </button>
            <button type="button" className="motion-ctl" onClick={replay} disabled={!ready}>
              Repetir
            </button>
          </div>
          <p className="sr-only" aria-live="polite">
            {message}
          </p>
        </div>
      </div>
    </section>
  );
}
