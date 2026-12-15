"use client";

import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { CaptureFlow } from "@/components/flow/CaptureFlow";
import { ConfirmView } from "@/components/flow/ConfirmView";
import { IntentForm } from "@/components/flow/IntentForm";
import { RecoveryForm } from "@/components/flow/RecoveryForm";
import type { ConfirmOutcome, ConfirmTransport, IntentTransport, ResendTransport, SubmitOutcome } from "@/components/flow/transport";
import type { LinkPurpose } from "@/domain/verification/link";
import type { RequestablePurpose } from "@/domain/intents/contract";

/**
 * Transporte simulado del laboratorio (solo `next dev`): no hace llamadas de red ni guarda nada.
 * Permite revisar cada estado del formulario y contar envíos y claves de idempotencia distintas.
 */
const SCENARIOS = {
  ok: "Solicitud aceptada (202)",
  slow: "Aceptada tras 3 s (carga)",
  service_error: "Error del servicio (503)",
  offline: "Sin conexión",
  rate_limited: "Límite alcanzado (429)",
  unavailable: "Registro deshabilitado (503)",
  notice_outdated: "Aviso desactualizado (422)",
  server_validation: "Correo rechazado por el servidor (422)",
} as const;
type Scenario = keyof typeof SCENARIOS;

function useLabTransport() {
  const [scenario, setScenarioState] = useState<Scenario>("ok");
  const scenarioRef = useRef<Scenario>("ok");
  const setScenario = (s: Scenario) => {
    scenarioRef.current = s;
    setScenarioState(s);
  };
  const [calls, setCalls] = useState(0);
  const keys = useRef(new Set<string>());
  const [distinct, setDistinct] = useState(0);
  const transport = useMemo<IntentTransport>(
    () => async (_body, key) => {
      keys.current.add(key);
      setCalls((c) => c + 1);
      setDistinct(keys.current.size);
      const s = scenarioRef.current;
      await new Promise((r) => setTimeout(r, s === "slow" ? 3000 : 400));
      const map: Record<Scenario, SubmitOutcome> = {
        ok: { kind: "accepted" },
        slow: { kind: "accepted" },
        service_error: { kind: "service_error" },
        offline: { kind: "offline" },
        rate_limited: { kind: "rate_limited" },
        unavailable: { kind: "unavailable" },
        notice_outdated: { kind: "notice_outdated" },
        server_validation: { kind: "validation", email: "unsupported" },
      };
      return map[s];
    },
    [],
  );
  // Reenvío simulado: mismo escenario que el alta (aceptado = respuesta neutral 202).
  const resendTransport = useMemo<ResendTransport>(() => (body, key) => transport({ ...body, marketing: false, notice_version: "lab" }, key), [transport]);
  return { scenario, setScenario, calls, distinct, transport, resendTransport };
}

function Controls({ lab }: { lab: ReturnType<typeof useLabTransport> }) {
  const id = useId();
  return (
    <div className="note-block" style={{ minWidth: 0 }}>
      <label htmlFor={id} className="small">
        Escenario (solo laboratorio)
      </label>
      <select id={id} style={{ width: "100%", minWidth: 0 }} value={lab.scenario} onChange={(e) => lab.setScenario(e.target.value as Scenario)}>
        {Object.entries(SCENARIOS).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <p className="small" data-testid="lab-calls">
        Envíos: {lab.calls} · claves distintas: {lab.distinct}
      </p>
    </div>
  );
}

export function LabCaptureFlow({ purpose, noticeVersion, intro }: { purpose: RequestablePurpose; noticeVersion: string; intro: ReactNode }) {
  const lab = useLabTransport();
  return (
    <div className="stack">
      <Controls lab={lab} />
      <CaptureFlow
        purpose={purpose}
        noticeVersion={noticeVersion}
        intro={intro}
        transport={lab.transport}
        resendTransport={lab.resendTransport}
        recoveryHref="/laboratorio/flujos/confirmar"
        marketingOptIn
      />
    </div>
  );
}

export function LabRoadmapForm({ noticeVersion }: { noticeVersion: string }) {
  const lab = useLabTransport();
  return (
    <div className="stack" style={{ minWidth: 0 }}>
      <Controls lab={lab} />
      <IntentForm
        purpose="roadmap_delivery"
        noticeVersion={noticeVersion}
        transport={lab.transport}
        resendTransport={lab.resendTransport}
        recoveryHref="/laboratorio/flujos/confirmar"
        headingLevel="h3"
        marketingOptIn
      />
    </div>
  );
}

/** Recuperación con el transporte simulado del laboratorio. */
export function LabRecovery({ purpose }: { purpose: RequestablePurpose }) {
  const lab = useLabTransport();
  return (
    <div className="stack" style={{ minWidth: 0 }}>
      <Controls lab={lab} />
      <RecoveryForm purpose={purpose} transport={lab.resendTransport} />
    </div>
  );
}

const CONFIRM_SCENARIOS = {
  confirmed: "Confirmado (200)",
  delivery_authorized: "Roadmap: confirmado con acceso a la guía (200 + cookie)",
  delivery_not_available: "Roadmap: confirmado sin acceso (revocado)",
  invalid: "Enlace no válido (410)",
  service_error: "Error del servicio (503)",
  offline: "Sin conexión",
  rate_limited: "Demasiados intentos (429)",
  unavailable: "Confirmación deshabilitada (503)",
  missing: "Página abierta sin token",
} as const;
type ConfirmScenario = keyof typeof CONFIRM_SCENARIOS;

/** /confirmar con token sintético y respuestas simuladas (sin red). Cambiar el escenario reinicia la vista. */
export function LabConfirm({ purpose }: { purpose: LinkPurpose }) {
  const id = useId();
  const [scenario, setScenario] = useState<ConfirmScenario>("confirmed");
  const scenarioRef = useRef<ConfirmScenario>("confirmed");
  const transport = useMemo<ConfirmTransport>(
    () => async (body) => {
      await new Promise((r) => setTimeout(r, 400));
      const s = scenarioRef.current;
      if (s === "confirmed" || s === "missing") return { kind: "confirmed", purpose: body.purpose, delivery: null };
      if (s === "delivery_authorized") return { kind: "confirmed", purpose: body.purpose, delivery: "authorized" };
      if (s === "delivery_not_available") return { kind: "confirmed", purpose: body.purpose, delivery: "not_available" };
      return { kind: s } as ConfirmOutcome;
    },
    [],
  );
  return (
    <div className="stack" style={{ minWidth: 0 }}>
      <div className="note-block" style={{ minWidth: 0 }}>
        <label htmlFor={id} className="small">
          Escenario de confirmación (solo laboratorio)
        </label>
        <select
          id={id}
          style={{ width: "100%", minWidth: 0 }}
          value={scenario}
          onChange={(e) => {
            scenarioRef.current = e.target.value as ConfirmScenario;
            setScenario(e.target.value as ConfirmScenario);
          }}
        >
          {Object.entries(CONFIRM_SCENARIOS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <ConfirmView
        key={`${purpose}-${scenario}`}
        purpose={purpose}
        transport={transport}
        initialToken={scenario === "missing" ? null : "LAB_TOKEN_SINTETICO_0000000000000000000000"}
        // Laboratorio: no salir de la demo; el estado «Preparando tu guía…» queda visible para revisarlo.
        navigate={() => undefined}
      />
    </div>
  );
}
