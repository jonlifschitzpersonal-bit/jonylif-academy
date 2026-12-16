"use client";

import { type CSSProperties, useState } from "react";
import { useReducedMotion } from "./useReducedMotion";

/**
 * Terminal de la portada (DEV-19, ADR-0019): una sesión ilustrativa de Claude Code que se escribe sola una vez.
 * - El CSS en reposo es el final: sin JS o con «reducir movimiento» se ve la sesión completa y quieta.
 * - Dura más de 5 s, así que tiene pausa (WCAG 2.2.2) y, al terminar, «Repetir».
 * - El texto de la sesión está entero en el DOM desde el principio (la animación es solo visual), así que los lectores
 *   de pantalla lo leen completo; los símbolos decorativos ($, >, ●, ✓) van ocultos.
 * - Superficie oscura (.dark): el anillo de foco usa el cobre claro, con contraste sobre el fondo.
 */

type Vars = CSSProperties & Record<`--${string}`, string | number>;

type TermLine =
  | { kind: "cmd" | "typed" | "ok" | "end"; text: string; at: number }
  | { kind: "step"; text: string; at: number; extra?: string };

const PROMPT = "Agrega validación al formulario";
const TYPE_MS = 45;
/** La terminal entra con el encabezado; la sesión arranca cuando ya es visible. */
const BASE = 1.2;
const AFTER_PROMPT = BASE + 0.6 + (PROMPT.length * TYPE_MS) / 1000 + 0.5;

const SESSION: TermLine[] = [
  { kind: "cmd", text: "claude", at: BASE },
  { kind: "typed", text: PROMPT, at: BASE + 0.6 },
  { kind: "step", text: "Leo src/reservas/form.tsx", at: AFTER_PROMPT },
  { kind: "step", text: "Plan: validar fecha y cupo, mostrar errores accesibles y escribir pruebas", at: AFTER_PROMPT + 0.8 },
  { kind: "step", text: "Edito form.tsx", extra: "+18 −4", at: AFTER_PROMPT + 1.9 },
  { kind: "step", text: "Corro npm test", at: AFTER_PROMPT + 2.8 },
  { kind: "ok", text: "12 pruebas pasaron", at: AFTER_PROMPT + 4.0 },
  { kind: "end", text: "Listo. ¿Revisamos el diff antes del commit?", at: AFTER_PROMPT + 4.8 },
];


function Line({ line }: { line: TermLine }) {
  const style: Vars = { "--at": `${line.at}s` };
  switch (line.kind) {
    case "cmd":
      return (
        <span className="t-line" style={style}>
          <span className="t-dim" aria-hidden="true">$</span> {line.text}
        </span>
      );
    case "typed":
      return (
        <span className="t-line" style={{ ...style, "--n": line.text.length, "--type": `${TYPE_MS}ms` } as Vars}>
          <span className="t-accent" aria-hidden="true">&gt;</span> <span className="t-typed">{line.text}</span>
        </span>
      );
    case "step":
      return (
        <span className="t-line t-step" style={style}>
          <span className="t-accent" aria-hidden="true">●</span> {line.text}
          {line.extra ? <span className="t-accent"> {line.extra}</span> : null}
        </span>
      );
    case "ok":
      return (
        <span className="t-line t-step t-ok" style={style}>
          <span className="t-accent" aria-hidden="true">✓</span> {line.text}
        </span>
      );
    case "end":
      return (
        <span className="t-line t-end" style={style}>
          {line.text}
          <span className="t-caret" aria-hidden="true" />
        </span>
      );
  }
}

export function TerminalSession() {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const reduced = useReducedMotion();

  return (
    <figure className="term dark" data-paused={paused ? "true" : undefined}>
      <div className="term-bar" aria-hidden="true">
        <span className="term-dot" />
        <span className="term-dot" />
        <span className="term-dot" />
        <span className="term-title">~/reservas</span>
      </div>
      <pre
        key={run}
        className="term-body"
        onAnimationEnd={(e) => {
          if ((e.target as HTMLElement).classList.contains("t-end")) setDone(true);
        }}
      >
        {SESSION.map((line) => (
          <Line key={line.text} line={line} />
        ))}
      </pre>
      <figcaption className="term-caption">
        <span>Ejemplo ilustrativo de una sesión de trabajo.</span>
        {reduced ? null : done ? (
          <button
            type="button"
            className="motion-ctl"
            onClick={() => {
              setDone(false);
              setPaused(false);
              setRun((r) => r + 1);
            }}
          >
            Repetir animación
          </button>
        ) : (
          <button type="button" className="motion-ctl" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            {paused ? "Reanudar animación" : "Pausar animación"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
