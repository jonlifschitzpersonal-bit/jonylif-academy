"use client";

import { useRef, useState } from "react";
import { keepShortWords } from "@/content/typography";
import { useScene } from "../scene";

export type MethodSceneStep = { title: string; text: string };

const STAGE_NAMES = ["Esquema", "Componentes", "Pruebas", "Proyecto previsto"] as const;

/**
 * La interfaz de reservas en cuatro estados, uno por paso de la metodología. Decorativa: los pasos lo dicen en texto.
 * 0 esquema · 1 componentes y estados · 2 validaciones · 3 un módulo dentro del proyecto integrador previsto.
 */
export function MethodVisual({ stage }: { stage: number }) {
  return (
    <div className="art art-framed mv2-mv" data-stage={stage} aria-hidden="true">
      <div className="mv2-mv-window">
        <div className="mv2-mv-bar">
          <span />
          <span />
          <span />
          <em>{stage === 3 ? "AI Product Studio · previsto" : STAGE_NAMES[stage]}</em>
        </div>
        <div className="mv2-mv-body">
          <div className="mv2-mv-app">
            <p className="mv2-mv-title">Reserva tu turno</p>
            <div className="mv2-mv-row">
              {["15", "16", "17", "18", "19"].map((d) => (
                <span key={d} className={d === "16" ? "mv2-mv-chip is-on" : "mv2-mv-chip"}>
                  {d}
                </span>
              ))}
            </div>
            <div className="mv2-mv-row">
              {["09:00", "09:30", "10:00"].map((h) => (
                <span key={h} className={h === "09:30" ? "mv2-mv-chip is-on" : "mv2-mv-chip"}>
                  {h}
                </span>
              ))}
            </div>
            <span className="mv2-mv-cta">Confirmar reserva</span>
            <ul className="mv2-mv-checks">
              <li>✓ Fecha requerida</li>
              <li>✓ Horario requerido</li>
              <li>✓ Confirmación visible</li>
            </ul>
          </div>
          <div className="mv2-mv-modules">
            <span>Reservas</span>
            <span>Agentes</span>
            <span>Automatizaciones</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Metodología como relato (DEV-22, ADR-0024; PDF Motion Design V2 §08): Aprende, Practica, Comprueba, Construye.
 * - Escritorio: la interfaz queda fija a la izquierda y cambia según el paso que está a la vista.
 * - Móvil: cada paso lleva su propia interfaz en el flujo normal.
 * - Sin JavaScript o con «reducir movimiento»: lista normal y la interfaz en su estado final.
 */
export function MethodScene({ steps }: { steps: readonly MethodSceneStep[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const last = steps.length - 1;
  const [active, setActive] = useState(last);

  useScene(ref, ({ root, mode, ScrollTrigger }) => {
    if (mode !== "desktop") return;
    const items = [...root.querySelectorAll<HTMLElement>(".mv2-method-step")];
    items.forEach((li, i) =>
      ScrollTrigger.create({
        trigger: li,
        start: "top 55%",
        end: "bottom 55%",
        onToggle: (self) => {
          if (self.isActive) setActive(i);
        },
      }),
    );
    // Antes del primer paso se ve el primero; pasado el último, el último.
    const first = items[0]!.getBoundingClientRect().top;
    setActive(first > window.innerHeight * 0.55 ? 0 : last);
    return () => setActive(last);
  });

  return (
    <div ref={ref} className="mv2-method">
      <div className="mv2-method-visual">
        <MethodVisual stage={active} />
      </div>
      <ol className="mv2-method-list">
        {steps.map((s, i) => (
          <li key={s.title} className="mv2-method-step" data-state={i === active ? "active" : undefined}>
            <span className="method-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="method-title">{keepShortWords(s.title)}</h3>
            <p className="muted">{s.text}</p>
            <div className="mv2-method-inline">
              <MethodVisual stage={i} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
