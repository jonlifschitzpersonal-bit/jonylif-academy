"use client";

import { useState } from "react";
import { HOME_RESULTS } from "@/content/academy";
import { ROBOTS, Robot } from "../AgentRobots";
import { DemoScene, type DemoApi, type DemoStep } from "./DemoScene";

/**
 * Resultados como tres demostraciones (DEV-22, ADR-0024; PDF Motion Design V2 §05–07).
 * Ilustrativas: no hay reservas, agentes ni automatizaciones reales, ni llamadas a la red.
 * Títulos y textos de cada escena: HOME_RESULTS (aprobados). Los pasos describen la demo, no prometen resultados.
 */

/* ---------- 01 · Aplicaciones: mini aplicación de reservas ---------- */

const BOOKING_STEPS: DemoStep[] = [
  { label: "Fecha", detail: "Se elige el día 16." },
  { label: "Horario", detail: "Se elige el horario de las 09:30." },
  { label: "Validación", detail: "Fecha y horario son válidos." },
  { label: "Reserva", detail: "Queda confirmada (de ejemplo)." },
];
const DATES = ["15", "16", "17", "18", "19"] as const;
const TIMES = ["09:00", "09:30", "10:00"] as const;

function BookingApp({ step, go }: DemoApi) {
  // Elección propia de la persona; sin elegir, la demo usa la del guion (16, 09:30).
  const [date, setDate] = useState<string>("16");
  const [time, setTime] = useState<string | null>("09:30");
  const [error, setError] = useState("");
  const shownTime = step >= 1 ? time : null;

  const pickDate = (d: string) => {
    setDate(d);
    setTime(null);
    setError("");
    go(0, `Fecha elegida: ${d}. Falta el horario.`);
  };
  const pickTime = (t: string) => {
    setTime(t);
    setError("");
    go(1, `Horario elegido: ${t}. Lista para confirmar.`);
  };
  const confirm = () => {
    if (!shownTime) {
      setError("Elige un horario antes de confirmar.");
      go(2, "No se puede confirmar: falta el horario.");
      return;
    }
    setError("");
    go(3, `Reserva de ejemplo confirmada: día ${date}, ${shownTime}. No se guardó nada.`);
  };

  const status =
    error && step === 2
      ? { icon: "✕", tone: "error", text: error }
      : step === 0
        ? { icon: "○", tone: "", text: "Elige un horario." }
        : step === 1
          ? { icon: "○", tone: "", text: "Lista para confirmar." }
          : step === 2
            ? { icon: "✓", tone: "ok", text: "Fecha válida · Horario válido." }
            : { icon: "✓", tone: "ok", text: `Confirmada: día ${date}, ${shownTime ?? "09:30"} (ejemplo).` };

  return (
    <div className="mv2-app" role="group" aria-label="Aplicación de ejemplo: reserva de turno">
      <div className="mv2-app-bar" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <div className="mv2-app-body">
        <p className="mv2-app-title">Reserva tu turno</p>
        <fieldset className="mv2-app-field">
          <legend>Fecha</legend>
          <div className="mv2-app-options">
            {DATES.map((d) => (
              <button key={d} type="button" className="mv2-app-option" aria-pressed={d === date} onClick={() => pickDate(d)}>
                {d}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="mv2-app-field">
          <legend>Horario</legend>
          <div className="mv2-app-options">
            {TIMES.map((t) => (
              <button key={t} type="button" className="mv2-app-option" aria-pressed={t === shownTime} onClick={() => pickTime(t)}>
                {t}
              </button>
            ))}
          </div>
        </fieldset>
        <button type="button" className="btn btn-block mv2-app-confirm" onClick={confirm}>
          {step === 3 ? "Reserva confirmada" : "Confirmar reserva"}
        </button>
        <p className="mv2-app-status" data-tone={status.tone || undefined}>
          <span aria-hidden="true">{status.icon}</span> {status.text}
        </p>
      </div>
    </div>
  );
}

/* ---------- 02 · Agentes: Product → UX → UI → Critic, con una vuelta de revisión ---------- */

const AGENT_STEPS: DemoStep[] = [
  { label: "Product", detail: "Define el objetivo de la tarea." },
  { label: "UX", detail: "Ordena el flujo." },
  { label: "UI", detail: "Construye la interfaz." },
  { label: "Critic", detail: "Detecta un problema de ejemplo y se lo devuelve a UI." },
  { label: "Aprobado", detail: "UI corrige y Critic aprueba." },
];
/** Dónde está la tarea (índice de robot) y quién trabaja en cada paso. */
const TASK_AT = [0, 1, 2, 2, 3] as const;
const ACTIVE = [0, 1, 2, 3, 3] as const;

function AgentsVisual({ step }: DemoApi) {
  const x = ROBOTS[TASK_AT[step] ?? 3]!.x;
  return (
    <div className="art art-framed mv2-agents" aria-hidden="true" data-step={step}>
      <svg viewBox="0 0 360 215" focusable="false">
        <rect className="robots-bg" width="360" height="215" />
        <line className="robots-wire" x1="54" y1="176" x2="306" y2="176" />
        {ROBOTS.map((r, i) => (
          <circle key={r.label} className={i <= TASK_AT[step]! ? "robots-node is-on" : "robots-node"} cx={r.x} cy="176" r="3" />
        ))}
        {ROBOTS.map((r, i) => (
          <g key={r.label} className={i === ACTIVE[step] ? "mv2-bot is-active" : "mv2-bot"}>
            <Robot x={r.x} label={r.label} i={i} />
          </g>
        ))}
        {/* Vuelta de revisión: Critic devuelve la tarea a UI */}
        <path className="mv2-agents-return" d="M300 196 C 280 212, 248 212, 228 196" />
        <g className="mv2-agents-issue" transform="translate(306 24)">
          <circle r="11" />
          <text y="4.5" textAnchor="middle" className="svg-sans">
            !
          </text>
        </g>
        <g className="mv2-agents-check" transform="translate(306 24)">
          <circle r="11" />
          <path d="M-5 0.5 -1.5 4 5 -3.5" />
        </g>
        <g className="mv2-agents-task" style={{ transform: `translate(${x}px, 176px)` }}>
          <rect x="-9" y="-9" width="18" height="18" rx="4" />
        </g>
      </svg>
    </div>
  );
}

/* ---------- 03 · Automatizaciones: Entrada → Proceso → Verificación, con un error que vuelve ---------- */

const FLOW_STEPS: DemoStep[] = [
  { label: "Entrada", detail: "Llega un evento." },
  { label: "Proceso", detail: "La tarea se ejecuta." },
  { label: "Verificación", detail: "Falta un dato: vuelve a Proceso con el aviso." },
  { label: "Verificación", detail: "Con el dato corregido, el resultado es válido." },
  { label: "Control", detail: "El estado final queda registrado como correcto." },
];
const NODES = [
  { x: 64, label: "Entrada" },
  { x: 180, label: "Proceso" },
  { x: 296, label: "Verificación" },
] as const;
const TOKEN_AT = [0, 1, 1, 2, 2] as const;

function FlowVisual({ step }: DemoApi) {
  const tokenX = NODES[TOKEN_AT[step] ?? 2]!.x;
  const state = step === 2 ? "error" : step >= 3 ? "ok" : "";
  return (
    <div className="art art-framed mv2-flow" aria-hidden="true" data-step={step} data-state={state || undefined}>
      <svg viewBox="0 0 360 215" focusable="false">
        <rect className="robots-bg" width="360" height="215" />
        <line className="mv2-flow-line" x1="64" y1="86" x2="296" y2="86" />
        <path className="mv2-flow-return" d="M286 112 C 262 140, 204 140, 186 112" />
        {NODES.map((n, i) => (
          <g key={n.label} className={TOKEN_AT[step] === i ? "mv2-flow-node is-active" : "mv2-flow-node"} transform={`translate(${n.x} 86)`}>
            <rect x="-50" y="-22" width="100" height="44" rx="4" />
            <text y="4" textAnchor="middle" className="svg-sans">
              {n.label}
            </text>
          </g>
        ))}
        <g className="mv2-flow-token" style={{ transform: `translate(${tokenX}px, 52px)` }}>
          <circle r="7" />
        </g>
        <line className="mv2-flow-control-line" x1="180" y1="108" x2="180" y2="160" />
        <g className="mv2-flow-control" transform="translate(180 178)">
          <rect x="-92" y="-18" width="184" height="36" rx="4" />
          <text y="4" textAnchor="middle" className="svg-sans">
            {step === 4 ? "✓ Control: correcto" : step === 2 ? "✕ Control: falta un dato" : "Control de resultados"}
          </text>
        </g>
      </svg>
    </div>
  );
}

/* ---------- Las tres escenas ---------- */

export function ResultsDemos() {
  const [apps, agents, autos] = HOME_RESULTS;
  return (
    <div className="mv2-results">
      <DemoScene id="demo-aplicaciones" index="01" title={apps!.title} text={apps!.text} steps={BOOKING_STEPS} visual={BookingApp} />
      <DemoScene id="demo-agentes" index="02" title={agents!.title} text={agents!.text} steps={AGENT_STEPS} visual={AgentsVisual} />
      <DemoScene id="demo-automatizaciones" index="03" title={autos!.title} text={autos!.text} steps={FLOW_STEPS} visual={FlowVisual} />
    </div>
  );
}
