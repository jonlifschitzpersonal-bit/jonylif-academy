"use client";

import { type CSSProperties, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

/**
 * Prototipo de movimiento (DEV-19, solo laboratorio). Reglas:
 * - el estado en reposo del CSS es el final y visible: si no hay JS, o con «reducir movimiento», no queda nada oculto;
 * - lo que se mueve más de 5 s tiene pausa (WCAG 2.2.2);
 * - nada se anima por hacer scroll, salvo el dibujo único de las ilustraciones al aparecer.
 */

type Vars = CSSProperties & Record<`--${string}`, string | number>;

const REDUCED = "(prefers-reduced-motion: reduce)";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(REDUCED).matches;
}

/** Preferencia del sistema, en vivo. En el servidor se asume sin preferencia (el CSS ya cubre ese caso). */
function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(REDUCED);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

/* ---------- 1. Terminal de la portada ---------- */

type TermLine =
  | { kind: "cmd"; text: string; at: number }
  | { kind: "typed"; text: string; at: number }
  | { kind: "step"; text: string; at: number; extra?: string }
  | { kind: "ok"; text: string; at: number }
  | { kind: "end"; text: string; at: number };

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

const TRANSCRIPT =
  "Ejemplo de sesión: se abre Claude Code y se le pide agregar validación al formulario. Lee el archivo del " +
  "formulario, propone un plan (validar fecha y cupo, mostrar errores accesibles y escribir pruebas), edita el " +
  "archivo, corre las pruebas (12 pasan) y propone revisar los cambios antes de guardarlos.";

function Line({ line }: { line: TermLine }) {
  const style: Vars = { "--at": `${line.at}s` };
  switch (line.kind) {
    case "cmd":
      return (
        <span className="t-line" style={style}>
          <span className="t-dim">$</span> {line.text}
        </span>
      );
    case "typed":
      return (
        <span className="t-line t-prompt" style={{ ...style, "--n": line.text.length, "--type": `${TYPE_MS}ms` } as Vars}>
          <span className="t-accent">&gt;</span> <span className="t-typed">{line.text}</span>
        </span>
      );
    case "step":
      return (
        <span className="t-line t-step" style={style}>
          <span className="t-accent">●</span> {line.text}
          {line.extra ? <span className="t-diff"> {line.extra}</span> : null}
        </span>
      );
    case "ok":
      return (
        <span className="t-line t-ok" style={style}>
          <span className="t-accent">✓</span> {line.text}
        </span>
      );
    case "end":
      return (
        <span className="t-line t-end" style={style}>
          {line.text}
          <span className="t-caret" />
        </span>
      );
  }
}

export function TerminalDemo() {
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const reduced = useReducedMotion();

  return (
    <figure className="term" data-paused={paused ? "true" : undefined}>
      <div className="term-bar" aria-hidden="true">
        <span className="term-dot" />
        <span className="term-dot" />
        <span className="term-dot" />
        <span className="term-title">~/reservas</span>
      </div>
      <pre
        key={run}
        className="term-body"
        aria-hidden="true"
        onAnimationEnd={(e) => {
          if ((e.target as HTMLElement).classList.contains("t-end")) setDone(true);
        }}
      >
        {SESSION.map((line) => (
          <Line key={line.text} line={line} />
        ))}
      </pre>
      <p className="sr-only">{TRANSCRIPT}</p>
      <figcaption className="term-caption">
        <span>Ejemplo ilustrativo de una sesión de trabajo.</span>
        {reduced ? null : done ? (
          <button
            type="button"
            className="term-ctl"
            onClick={() => {
              setDone(false);
              setPaused(false);
              setRun((r) => r + 1);
            }}
          >
            Repetir animación
          </button>
        ) : (
          <button type="button" className="term-ctl" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
            {paused ? "Reanudar animación" : "Pausar animación"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}

/* ---------- 3. Metodología: cuatro pasos en ciclo ---------- */

export type MethodStep = { title: string; text: string };

export function MethodSteps({ steps }: { steps: MethodStep[] }) {
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  return (
    <div className="steps" data-paused={paused ? "true" : undefined}>
      <ol className="steps-list">
        {steps.map((s, i) => (
          <li key={s.title} className="step" style={{ "--i": i, "--n": steps.length } as Vars}>
            <span className="step-num" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="step-title">{s.title}</h3>
            <p className="muted">{s.text}</p>
          </li>
        ))}
      </ol>
      {reduced ? null : (
        <button type="button" className="term-ctl steps-ctl" aria-pressed={paused} onClick={() => setPaused((p) => !p)}>
          {paused ? "Reanudar animación" : "Pausar animación"}
        </button>
      )}
    </div>
  );
}

/* ---------- 4. Ilustraciones que se dibujan al aparecer ---------- */

/**
 * Dibuja una vez los trazos de una ilustración cuando entra en pantalla. Si ya estaba visible al cargar, o con
 * «reducir movimiento», queda dibujada sin animar (no se oculta algo que la persona ya está viendo).
 * `svg` es contenido estático propio (illustrations.ts); solo se le agrega pathLength para medir los trazos.
 */
export function DrawIllustration({ svg, framed = false }: { svg: string; framed?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"static" | "armed" | "drawn">("static");

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !("IntersectionObserver" in window)) return;
    let first = true;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (first) {
          first = false;
          if (visible) {
            io.disconnect();
            return;
          }
          setState("armed");
          return;
        }
        if (visible) {
          io.disconnect();
          requestAnimationFrame(() => setState("drawn"));
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const html = { __html: svg.replaceAll("<path ", '<path pathLength="1" ') };
  return (
    <div
      ref={ref}
      className={framed ? "art art-framed draw" : "art draw"}
      data-draw={state}
      aria-hidden="true"
      dangerouslySetInnerHTML={html}
    />
  );
}

/* ---------- 6. Cambio de página (simulado dentro del laboratorio) ---------- */

const PAGES = [
  { id: "inicio", eyebrow: "Inicio", title: "Aprende a construir con inteligencia artificial." },
  { id: "curso", eyebrow: "Formación", title: "Claude Code: De Cero a Experto" },
] as const;

type ViewTransitionDocument = Document & { startViewTransition?: (cb: () => void) => unknown };

export function PageTransitionDemo() {
  const [page, setPage] = useState(0);
  const current = PAGES[page]!;
  const go = () => {
    const next = () => flushSync(() => setPage((p) => (p + 1) % PAGES.length));
    const doc = document as ViewTransitionDocument;
    if (doc.startViewTransition && !prefersReducedMotion()) doc.startViewTransition(next);
    else next();
  };
  return (
    <div className="stack">
      <div className="vt-frame">
        <div className="vt-page" data-page={current.id}>
          <p className="eyebrow">{current.eyebrow}</p>
          <p className="vt-title">{current.title}</p>
        </div>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={go}>
          Ir a «{PAGES[(page + 1) % PAGES.length]!.eyebrow}»
        </button>
      </div>
    </div>
  );
}
