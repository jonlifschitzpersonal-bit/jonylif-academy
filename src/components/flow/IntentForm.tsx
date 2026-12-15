"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { currentCampaign } from "@/components/analytics/send";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { FLOW_COPY, MARKETING_OPT_IN_HELP, MARKETING_OPT_IN_LABEL, RECOVERY_PATH, RECOVERY_TEXT, STATUS_TEXT } from "@/content/capture";
import { normalizeEmail } from "@/domain/contacts/email";
import { EMAIL_ERROR_TEXT, type EmailError, type RequestablePurpose } from "@/domain/intents/contract";
import { fetchResendTransport, fetchTransport, type IntentTransport, type ResendTransport } from "./transport";

/**
 * Formulario de solicitud (DEV-09/10; contratos Field, Checkbox, FormStatus y VerificationPanel del handoff).
 * - El correo vive solo en memoria: nunca en localStorage, sessionStorage ni en la URL.
 * - Un reintento del mismo contenido reutiliza la clave de idempotencia; cambiar el contenido genera otra.
 * - Solo una respuesta 202 real lleva al estado pendiente; ningún otro estado anuncia éxito.
 */
export type FormPhase =
  | "idle"
  | "submitting"
  | "accepted_pending"
  | "validation_error"
  | "service_error"
  | "offline"
  | "rate_limited"
  | "unavailable"
  | "notice_outdated";

const ERROR_TEXT: Partial<Record<FormPhase, string>> = {
  service_error: STATUS_TEXT.serviceError,
  offline: STATUS_TEXT.offline,
  rate_limited: STATUS_TEXT.rateLimited,
  unavailable: STATUS_TEXT.unavailable,
  notice_outdated: STATUS_TEXT.noticeOutdated,
};

const noopSubscribe = () => () => undefined;

function newKey(): string {
  return crypto.randomUUID();
}

export function IntentForm({
  purpose,
  noticeVersion,
  privacyHref,
  transport = fetchTransport,
  resendTransport = fetchResendTransport,
  recoveryHref,
  onPhaseChange,
  headingLevel = "h2",
  marketingOptIn = false,
}: {
  purpose: RequestablePurpose;
  noticeVersion: string;
  /** Enlace al aviso de privacidad solo cuando está aprobado (gate Legal). */
  privacyHref?: `/${string}` | undefined;
  transport?: IntentTransport;
  /** «Solicitar otro enlace» desde el estado pendiente (DEV-10), con el correo que sigue en memoria. */
  resendTransport?: ResendTransport;
  /** Destino de «Solicita un nuevo enlace»; por defecto, el estado de recuperación de la página del propósito. */
  recoveryHref?: `/${string}`;
  onPhaseChange?: (phase: FormPhase) => void;
  headingLevel?: "h2" | "h3";
  /** Casilla de novedades: solo con MARKETING_ENABLED (DEV-12). Apagada, no se muestra ni se envía marcada. */
  marketingOptIn?: boolean;
}) {
  const copy = FLOW_COPY[purpose];
  const id = useId();
  const emailId = `${id}-email`;
  const emailErrId = `${id}-email-error`;
  const [phase, setPhaseState] = useState<FormPhase>("idle");
  const [email, setEmail] = useState("");
  const [marketing, setMarketing] = useState(false);
  const [emailError, setEmailError] = useState<EmailError | null>(null);
  const [sentMarketing, setSentMarketing] = useState(false);
  const [resend, setResend] = useState<"idle" | "sending" | "sent" | "error" | "rate_limited" | "offline">("idle");
  const attempt = useRef<{ key: string; signature: string } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef<HTMLHeadingElement>(null);
  const focusTarget = useRef<"email" | "error" | "pending" | null>(null);
  // Hasta hidratar, el botón queda deshabilitado: un envío nativo (sin JavaScript) pondría el correo en la URL.
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);

  function setPhase(next: FormPhase, focus: "email" | "error" | "pending" | null = null) {
    focusTarget.current = focus;
    setPhaseState(next);
    onPhaseChange?.(next);
  }

  // Foco tras cambiar de estado: primer campo con error, mensaje de error o encabezado del estado nuevo.
  useEffect(() => {
    const t = focusTarget.current;
    focusTarget.current = null;
    if (t === "email") emailRef.current?.focus();
    else if (t === "error") errorRef.current?.focus();
    else if (t === "pending") pendingRef.current?.focus();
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
    const wantsMarketing = marketingOptIn && marketing;
    const signature = JSON.stringify([purpose, checked.key, wantsMarketing, noticeVersion]);
    if (!attempt.current || attempt.current.signature !== signature) attempt.current = { key: newKey(), signature };
    setPhase("submitting");
    // Campaña de llegada (DEV-13): solo con analítica encendida y solo valores de la lista cerrada.
    const campaign = currentCampaign();
    const outcome = await transport(
      { purpose, email, marketing: wantsMarketing, notice_version: noticeVersion, ...(campaign ? { campaign } : {}) },
      attempt.current.key,
    );
    switch (outcome.kind) {
      case "accepted":
        setSentMarketing(wantsMarketing);
        setResend("idle");
        setPhase("accepted_pending", "pending");
        return;
      case "validation":
        setEmailError(outcome.email);
        setPhase("validation_error", "email");
        return;
      case "conflict":
        // La clave quedó asociada a otro contenido: el próximo intento usa una nueva.
        attempt.current = null;
        setPhase("service_error", "error");
        return;
      default:
        setPhase(outcome.kind, "error");
    }
  }

  function correctAddress() {
    setPhase("idle", "email");
  }

  // Pedido consciente de otro enlace: clave nueva en cada clic. La respuesta es neutral y no cambia el consentimiento.
  const resendInFlight = useRef(false);
  async function resendLink() {
    if (resendInFlight.current) return;
    resendInFlight.current = true;
    setResend("sending");
    const outcome = await resendTransport({ purpose, email }, newKey()).finally(() => {
      resendInFlight.current = false;
    });
    setResend(
      outcome.kind === "accepted"
        ? "sent"
        : outcome.kind === "rate_limited" || outcome.kind === "offline"
          ? outcome.kind
          : "error",
    );
  }

  const resendMessage = {
    idle: "",
    sending: "Enviando la solicitud…",
    sent: RECOVERY_TEXT.inlineSent,
    error: STATUS_TEXT.serviceError,
    rate_limited: STATUS_TEXT.rateLimited,
    offline: STATUS_TEXT.offline,
  }[resend];

  const Heading = headingLevel;

  if (phase === "accepted_pending") {
    return (
      <div className="form flow-result stack" data-phase={phase}>
        <p className="flow-status">Solicitud pendiente</p>
        <Heading ref={pendingRef} tabIndex={-1} className="flow-heading">
          Revisa tu <em>correo.</em>
        </Heading>
        <p>{STATUS_TEXT.pendingBody}</p>
        {sentMarketing ? <p className="small muted">{STATUS_TEXT.pendingMarketing}</p> : null}
        <div className="actions">
          <Button variant="secondary" onClick={resendLink} loading={resend === "sending"} loadingLabel="Enviando…">
            {RECOVERY_TEXT.submit}
          </Button>
          <Button variant="secondary" onClick={correctAddress}>
            Corregir dirección
          </Button>
        </div>
        <p className="small" role="status" aria-live="polite" data-resend={resend}>
          {resendMessage}
        </p>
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
      <Heading className="form-title">{copy.formTitle}</Heading>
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
      {marketingOptIn ? (
        <div className="check-field">
          <label className="check">
            <input type="checkbox" name="marketing" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
            <span>{MARKETING_OPT_IN_LABEL}</span>
          </label>
          <p className="small muted">{MARKETING_OPT_IN_HELP}</p>
        </div>
      ) : null}
      <p className="small muted">
        {copy.notice}
        {privacyHref ? (
          <>
            {" "}
            <a className="text-link" href={privacyHref}>
              Cómo tratamos tus datos
            </a>
            .
          </>
        ) : null}
      </p>
      {errorText ? (
        <div ref={errorRef} tabIndex={-1} className="form-alert" role="alert">
          <p>{errorText}</p>
        </div>
      ) : null}
      <Button type="submit" block loading={submitting} loadingLabel="Enviando…" disabled={!ready}>
        {phase === "service_error" || phase === "offline" ? "Reintentar" : copy.submit}
      </Button>
      <p className="sr-only" role="status" aria-live="polite">
        {submitting ? "Enviando la solicitud…" : ""}
      </p>
      <p className="small muted">
        {RECOVERY_TEXT.entryQuestion}{" "}
        <Link className="text-link" href={recoveryHref ?? RECOVERY_PATH[purpose]}>
          {RECOVERY_TEXT.entryLink}
        </Link>
        .
      </p>
    </form>
  );
}
