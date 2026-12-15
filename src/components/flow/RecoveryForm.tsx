"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { RECOVERY_TEXT, STATUS_TEXT } from "@/content/capture";
import { normalizeEmail } from "@/domain/contacts/email";
import { EMAIL_ERROR_TEXT, type EmailError, type RequestablePurpose } from "@/domain/intents/contract";
import { fetchResendTransport, type ResendTransport } from "./transport";

/**
 * «Solicita un nuevo enlace» (DEV-10, contrato VerificationPanel: reenvío neutral). Pide solo el correo.
 * - La respuesta es la misma exista o no la solicitud: nunca revela si la dirección está registrada.
 * - No cambia preferencias ni suscribe a nada. El correo vive solo en memoria.
 * - Un reintento del mismo correo reutiliza la clave de idempotencia; otro correo genera otra.
 */
type Phase = "idle" | "submitting" | "sent" | "validation_error" | "service_error" | "offline" | "rate_limited" | "unavailable";

const ERROR_TEXT: Partial<Record<Phase, string>> = {
  service_error: STATUS_TEXT.serviceError,
  offline: STATUS_TEXT.offline,
  rate_limited: STATUS_TEXT.rateLimited,
  unavailable: STATUS_TEXT.unavailable,
};

const noopSubscribe = () => () => undefined;

export function RecoveryForm({
  purpose,
  transport = fetchResendTransport,
  headingLevel = "h2",
}: {
  purpose: RequestablePurpose;
  transport?: ResendTransport;
  headingLevel?: "h2" | "h3";
}) {
  const id = useId();
  const emailId = `${id}-email`;
  const emailErrId = `${id}-email-error`;
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<EmailError | null>(null);
  const attempt = useRef<{ key: string; signature: string } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const sentRef = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"email" | "error" | "sent" | null>(null);
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);

  function setPhase(next: Phase, focus: "email" | "error" | "sent" | null = null) {
    focusTarget.current = focus;
    setPhaseState(next);
  }

  useEffect(() => {
    const t = focusTarget.current;
    focusTarget.current = null;
    if (t === "email") emailRef.current?.focus();
    else if (t === "error") errorRef.current?.focus();
    else if (t === "sent") sentRef.current?.focus();
  }, [phase]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (phase === "submitting") return;
    const checked = normalizeEmail(email);
    if (!checked.ok) {
      setEmailError(checked.reason);
      setPhase("validation_error", "email");
      return;
    }
    setEmailError(null);
    const signature = JSON.stringify([purpose, checked.key]);
    if (!attempt.current || attempt.current.signature !== signature) attempt.current = { key: crypto.randomUUID(), signature };
    setPhase("submitting");
    const outcome = await transport({ purpose, email }, attempt.current.key);
    switch (outcome.kind) {
      case "accepted":
        // Un pedido nuevo (p. ej. tras esperar) lleva otra clave.
        attempt.current = null;
        setPhase("sent", "sent");
        return;
      case "validation":
        setEmailError(outcome.email);
        setPhase("validation_error", "email");
        return;
      case "rate_limited":
      case "unavailable":
      case "offline":
        setPhase(outcome.kind, "error");
        return;
      case "conflict":
        attempt.current = null;
        setPhase("service_error", "error");
        return;
      default:
        setPhase("service_error", "error");
    }
  }

  const Heading = headingLevel;

  if (phase === "sent") {
    return (
      <div className="form flow-result stack" data-phase={phase}>
        <p className="flow-status">Solicitud recibida</p>
        <Heading ref={sentRef} tabIndex={-1} className="flow-heading">
          Revisa tu <em>correo.</em>
        </Heading>
        <p>{RECOVERY_TEXT.sentBody}</p>
        <p className="small muted">{RECOVERY_TEXT.sentHint}</p>
        <div className="actions">
          <Button variant="secondary" onClick={() => setPhase("idle", "email")}>
            {RECOVERY_TEXT.otherAddress}
          </Button>
        </div>
      </div>
    );
  }

  const errorText = ERROR_TEXT[phase];
  const submitting = phase === "submitting";

  return (
    <form
      className="form stack"
      method="post"
      noValidate
      onSubmit={onSubmit}
      aria-busy={submitting || undefined}
      data-phase={phase}
      data-ready={ready || undefined}
    >
      <Heading className="form-title">{RECOVERY_TEXT.submit}</Heading>
      <div className="field">
        <label htmlFor={emailId}>Correo electrónico (obligatorio)</label>
        <input
          ref={emailRef}
          id={emailId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={320}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? emailErrId : undefined}
        />
        {emailError ? (
          <p className="field-error" id={emailErrId}>
            {EMAIL_ERROR_TEXT[emailError]}
          </p>
        ) : null}
      </div>
      <p className="small muted">{RECOVERY_TEXT.neutral}</p>
      {errorText ? (
        <div ref={errorRef} tabIndex={-1} className="form-alert" role="alert">
          <p>{errorText}</p>
        </div>
      ) : null}
      <Button type="submit" block loading={submitting} loadingLabel="Enviando…" disabled={!ready}>
        {phase === "service_error" || phase === "offline" ? "Reintentar" : RECOVERY_TEXT.submit}
      </Button>
      <p className="sr-only" role="status" aria-live="polite">
        {submitting ? "Enviando la solicitud…" : ""}
      </p>
    </form>
  );
}
