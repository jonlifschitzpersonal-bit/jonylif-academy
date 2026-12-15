"use client";

import { useEffect, useRef, useState } from "react";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/Button";
import { UNSUBSCRIBE_TEXT } from "@/content/capture";
import { fetchUnsubscribeTransport, type UnsubscribeTransport } from "./transport";

/**
 * Pantalla /novedades/baja (DEV-12, ADR-0014). Mismo patrón que /confirmar:
 * - La credencial llega en el fragmento (#…), que no viaja al servidor; se lee al montar y se borra de la barra.
 * - Abrir la página no cambia nada: solo el botón «Darme de baja» hace POST /api/preferences.
 * - La credencial vive solo en memoria de esta pantalla; nunca en almacenamiento del navegador ni analytics.
 * - «Baja registrada» solo con un 200 real. La credencial es reutilizable: tras la baja no se descarta, pero la
 *   pantalla ya no ofrece repetirla.
 */
type Phase = "reading" | "ready" | "submitting" | "done" | "invalid" | "service_error" | "offline" | "rate_limited" | "unavailable";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const ERROR_TEXT: Partial<Record<Phase, string>> = {
  service_error: UNSUBSCRIBE_TEXT.serviceError,
  offline: UNSUBSCRIBE_TEXT.offline,
  rate_limited: UNSUBSCRIBE_TEXT.rateLimited,
  unavailable: UNSUBSCRIBE_TEXT.unavailable,
};

function takeTokenFromFragment(): string | null {
  const raw = window.location.hash.slice(1);
  if (raw) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return TOKEN_RE.test(raw) ? raw : null;
}

export function UnsubscribeView({ transport = fetchUnsubscribeTransport }: { transport?: UnsubscribeTransport }) {
  const [phase, setPhase] = useState<Phase>("reading");
  const token = useRef<string | null>(null);
  const fragmentRead = useRef(false);
  const inFlight = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!fragmentRead.current) {
      fragmentRead.current = true;
      token.current = takeTokenFromFragment();
    }
    setPhase(token.current ? "ready" : "invalid");
  }, []);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    if (ERROR_TEXT[phase]) errorRef.current?.focus();
    else headingRef.current?.focus();
  }, [phase]);

  async function submit() {
    if (!token.current || inFlight.current) return;
    inFlight.current = true;
    setPhase("submitting");
    try {
      const outcome = await transport({ token: token.current, action: "unsubscribe" });
      moveFocus.current = true;
      if (outcome.kind === "unsubscribed" || outcome.kind === "invalid") token.current = null;
      setPhase(outcome.kind === "unsubscribed" ? "done" : outcome.kind);
    } finally {
      inFlight.current = false;
    }
  }

  const errorText = ERROR_TEXT[phase];
  const T = UNSUBSCRIBE_TEXT;

  return (
    <div className="stack" data-phase={phase}>
      <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Baja de novedades" }]} />
      <div className="flow-panel">
        {phase === "done" ? (
          <>
            <p className="flow-status" data-tone="success">
              {T.doneStatus}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {T.doneLead} <em>{T.doneAccent}</em>
            </h1>
            <p>{T.doneBody}</p>
            <div className="actions">
              <ButtonLink href="/">Ir al inicio</ButtonLink>
            </div>
          </>
        ) : phase === "invalid" ? (
          <>
            <p className="flow-status" data-tone="error">
              {T.invalidStatus}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {T.invalidLead} <em>{T.invalidAccent}</em>
            </h1>
            <p>{T.invalidBody}</p>
            <div className="actions">
              <ButtonLink href="/ayuda">{T.help}</ButtonLink>
              <ButtonLink href="/" variant="secondary">
                Ir al inicio
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p className="flow-status">{T.status}</p>
            <h1 ref={headingRef} tabIndex={-1}>
              {T.titleLead} <em>{T.titleAccent}</em>
            </h1>
            <p>{T.intro}</p>
            {errorText ? (
              <div ref={errorRef} tabIndex={-1} className="form-alert" role="alert">
                <p>{errorText}</p>
              </div>
            ) : null}
            <div className="actions">
              <Button onClick={submit} loading={phase === "submitting"} loadingLabel={T.busy} disabled={phase === "reading"}>
                {phase === "service_error" || phase === "offline" ? T.retry : T.button}
              </Button>
            </div>
            <p className="flow-note">{T.noAutoEffect}</p>
          </>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {phase === "submitting" ? T.busy : ""}
        </p>
      </div>
    </div>
  );
}
