"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { CONFIRM_COPY, CONFIRM_TEXT } from "@/content/capture";
import { DELIVERY_PATHS } from "@/content/delivery";
import type { LinkPurpose } from "@/domain/verification/link";
import { FlowSteps } from "./FlowSteps";
import { fetchConfirmTransport, type ConfirmTransport } from "./transport";

/**
 * Pantalla /confirmar (DEV-10, ADR-0012; contrato VerificationPanel).
 * - El token llega en el fragmento (#…), que el navegador no envía al servidor. Al montar se lee y se borra de
 *   la barra de direcciones (history.replaceState): no queda en el historial, en marcadores ni en Referer.
 * - Abrir la página no confirma nada: solo el botón «Confirmar mi correo» hace POST /api/confirm.
 * - El token vive solo en memoria de esta pantalla; nunca en localStorage, sessionStorage, cookies ni analytics.
 * - «Correo confirmado» solo aparece con un 200 real del servidor.
 * - Roadmap con sesión de descarga abierta (DEV-11): reemplaza la página por /recursos/roadmap/gracias, que muestra
 *   el acceso real leído de la base (la credencial viaja en una cookie HttpOnly, no la ve esta pantalla).
 */
type Phase = "reading" | "ready" | "submitting" | "confirmed" | "delivering" | "invalid" | "service_error" | "offline" | "rate_limited" | "unavailable";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const ERROR_TEXT: Partial<Record<Phase, string>> = {
  service_error: CONFIRM_TEXT.serviceError,
  offline: CONFIRM_TEXT.offline,
  rate_limited: CONFIRM_TEXT.rateLimited,
  unavailable: CONFIRM_TEXT.unavailable,
};

/** Lee el token del fragmento y lo borra de la URL visible. null si no hay uno con forma válida. */
function takeTokenFromFragment(): string | null {
  const raw = window.location.hash.slice(1);
  if (raw) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return TOKEN_RE.test(raw) ? raw : null;
}

export function ConfirmView({
  purpose,
  transport = fetchConfirmTransport,
  initialToken,
  navigate = (path) => window.location.replace(path),
}: {
  purpose: LinkPurpose;
  transport?: ConfirmTransport;
  /** Solo laboratorio: token sintético en lugar del fragmento. */
  initialToken?: string | null;
  /** Solo laboratorio: evita salir de la página de demostración. */
  navigate?: (path: string) => void;
}) {
  const copy = CONFIRM_COPY[purpose];
  const [phase, setPhase] = useState<Phase>("reading");
  const token = useRef<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const fragmentRead = useRef(false);
  const inFlight = useRef(false);

  useEffect(() => {
    // Lectura única: el fragmento se borra al leerlo, así que el doble efecto de StrictMode no debe releerlo.
    if (!fragmentRead.current) {
      fragmentRead.current = true;
      token.current = initialToken !== undefined ? initialToken : takeTokenFromFragment();
    }
    // El estado inicial depende del navegador (el fragmento), no del servidor.
    setPhase(token.current ? "ready" : "invalid");
  }, [initialToken]);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    if (ERROR_TEXT[phase]) errorRef.current?.focus();
    else headingRef.current?.focus();
  }, [phase]);

  async function confirm() {
    // Freno síncrono: un segundo clic (o Enter repetido) no lanza otro POST mientras hay uno en vuelo.
    if (!token.current || inFlight.current) return;
    inFlight.current = true;
    setPhase("submitting");
    try {
      const outcome = await transport({ token: token.current, purpose });
      moveFocus.current = true;
      if (outcome.kind === "confirmed" || outcome.kind === "invalid") token.current = null;
      if (outcome.kind === "confirmed" && outcome.delivery === "authorized") {
        setPhase("delivering");
        navigate(DELIVERY_PATHS.result);
        return;
      }
      setPhase(outcome.kind);
    } finally {
      inFlight.current = false;
    }
  }

  const step = phase === "confirmed" ? copy.doneStep : phase === "delivering" ? 2 : 1;
  const errorText = ERROR_TEXT[phase];
  const recovery = copy.recovery;

  return (
    <div className="stack" data-phase={phase}>
      <Breadcrumbs items={[{ label: "Inicio", href: "/" }, ...(copy.crumb ? [copy.crumb] : []), { label: "Confirmación" }]} />
      <FlowSteps steps={copy.steps} current={step} />
      <div className="flow-panel">
        {phase === "delivering" ? (
          <>
            <p className="flow-status" data-tone="success">
              {CONFIRM_TEXT.doneStatus}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {CONFIRM_TEXT.deliveringLead} <em>{CONFIRM_TEXT.deliveringAccent}</em>
            </h1>
            <div className="actions">
              <a className="btn" href={DELIVERY_PATHS.result}>
                {CONFIRM_TEXT.deliveringAction}
              </a>
            </div>
          </>
        ) : phase === "confirmed" ? (
          <>
            <p className="flow-status" data-tone="success">
              {copy.doneStatus}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {copy.doneLead} <em>{copy.doneAccent}</em>
            </h1>
            <p>{copy.doneBody}</p>
            <div className="actions">
              <ButtonLink href={copy.back.href}>{copy.back.label}</ButtonLink>
              <ButtonLink href="/" variant="secondary">
                Ir al inicio
              </ButtonLink>
            </div>
          </>
        ) : phase === "invalid" ? (
          <>
            <p className="flow-status" data-tone="error">
              {CONFIRM_TEXT.invalidStatus}
            </p>
            <h1 ref={headingRef} tabIndex={-1}>
              {CONFIRM_TEXT.invalidLead} <em>{CONFIRM_TEXT.invalidAccent}</em>
            </h1>
            <p>{CONFIRM_TEXT.invalidBody}</p>
            {copy.invalidHint ? <p>{copy.invalidHint}</p> : null}
            <div className="actions">
              {recovery ? <ButtonLink href={recovery}>{CONFIRM_TEXT.invalidAction}</ButtonLink> : null}
              <ButtonLink href={copy.back.href} variant={recovery ? "secondary" : "primary"}>
                {copy.back.label}
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <p className="flow-status">{CONFIRM_TEXT.status}</p>
            <h1 ref={headingRef} tabIndex={-1}>
              {copy.titleLead} <em>{copy.titleAccent}</em>
            </h1>
            <p>{copy.intro}</p>
            {errorText ? (
              <div ref={errorRef} tabIndex={-1} className="form-alert" role="alert">
                <p>{errorText}</p>
              </div>
            ) : null}
            <div className="actions">
              <Button
                onClick={confirm}
                loading={phase === "submitting"}
                loadingLabel={CONFIRM_TEXT.busy}
                disabled={phase === "reading"}
              >
                {phase === "service_error" || phase === "offline" ? CONFIRM_TEXT.retry : copy.button}
              </Button>
            </div>
            <p className="flow-note">{CONFIRM_TEXT.noAutoEffect}</p>
          </>
        )}
        <p className="sr-only" role="status" aria-live="polite">
          {phase === "submitting" ? CONFIRM_TEXT.busy : ""}
        </p>
      </div>
    </div>
  );
}
