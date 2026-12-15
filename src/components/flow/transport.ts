import type { EmailError, IntentRequest, IntentResponse, ResendRequest } from "@/domain/intents/contract";
import type { ConfirmRequest, ConfirmResponse, LinkPurpose, PreferencesRequest, PreferencesResponse } from "@/domain/verification/link";
import { IDEMPOTENCY_HEADER } from "@/domain/intents/contract";

/**
 * Resultado de enviar una solicitud, tal como lo ve el formulario. Solo «accepted» viene de una respuesta 202
 * real del servidor; todo lo demás es un error que no anuncia éxito.
 */
export type SubmitOutcome =
  | { kind: "accepted" }
  | { kind: "validation"; email: EmailError }
  | { kind: "notice_outdated" }
  | { kind: "conflict" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" }
  | { kind: "service_error" }
  | { kind: "offline" };

export type IntentTransport = (body: IntentRequest, idempotencyKey: string) => Promise<SubmitOutcome>;

const TIMEOUT_MS = 15_000;

type Posted = { kind: "response"; status: number; data: unknown } | { kind: "offline" } | { kind: "service_error" };

/** POST JSON al propio sitio. Un timeout o un cuerpo ilegible se tratan como error del servicio. */
async function postJson(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Posted> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { kind: "offline" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
      referrerPolicy: "no-referrer",
    });
  } catch {
    return typeof navigator !== "undefined" && navigator.onLine === false ? { kind: "offline" } : { kind: "service_error" };
  } finally {
    clearTimeout(timer);
  }
  try {
    return { kind: "response", status: res.status, data: await res.json() };
  } catch {
    return { kind: "service_error" };
  }
}

function toOutcome(posted: Posted): SubmitOutcome {
  if (posted.kind !== "response") return posted;
  const data = posted.data as IntentResponse | null;
  if (!data || typeof data !== "object") return { kind: "service_error" };
  if (posted.status === 202 && "status" in data && data.status === "accepted_pending") return { kind: "accepted" };
  if (!("error" in data)) return { kind: "service_error" };
  switch (data.error) {
    case "validation":
      return data.fields.email ? { kind: "validation", email: data.fields.email } : { kind: "service_error" };
    case "notice_outdated":
      return { kind: "notice_outdated" };
    case "idempotency_conflict":
      return { kind: "conflict" };
    case "rate_limited":
      return { kind: "rate_limited" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return { kind: "service_error" };
  }
}

/** Transporte real: POST /api/intents. */
export const fetchTransport: IntentTransport = async (body, idempotencyKey) =>
  toOutcome(await postJson("/api/intents", body, { [IDEMPOTENCY_HEADER]: idempotencyKey }));

/** «Solicitar otro enlace» (DEV-10): POST /api/intents/resend. «accepted» es la respuesta neutral 202. */
export type ResendTransport = (body: ResendRequest, idempotencyKey: string) => Promise<SubmitOutcome>;
export const fetchResendTransport: ResendTransport = async (body, idempotencyKey) =>
  toOutcome(await postJson("/api/intents/resend", body, { [IDEMPOTENCY_HEADER]: idempotencyKey }));

/** Confirmación explícita (DEV-10): POST /api/confirm. Solo un 200 real cuenta como confirmado. */
export type ConfirmOutcome =
  | { kind: "confirmed"; purpose: LinkPurpose; delivery: "authorized" | "not_available" | null }
  | { kind: "invalid" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" }
  | { kind: "service_error" }
  | { kind: "offline" };
export type ConfirmTransport = (body: ConfirmRequest) => Promise<ConfirmOutcome>;

export const fetchConfirmTransport: ConfirmTransport = async (body) => {
  const posted = await postJson("/api/confirm", body);
  if (posted.kind !== "response") return posted;
  const data = posted.data as ConfirmResponse | null;
  if (!data || typeof data !== "object") return { kind: "service_error" };
  if (posted.status === 200 && "status" in data && data.status === "confirmed" && data.purpose === body.purpose) {
    const delivery = data.delivery === "authorized" || data.delivery === "not_available" ? data.delivery : null;
    return { kind: "confirmed", purpose: data.purpose, delivery };
  }
  if (!("error" in data)) return { kind: "service_error" };
  switch (data.error) {
    case "link_invalid":
      return { kind: "invalid" };
    case "rate_limited":
      return { kind: "rate_limited" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return { kind: "service_error" };
  }
};

/** Baja de novedades (DEV-12): POST /api/preferences. Solo un 200 real cuenta como baja registrada. */
export type UnsubscribeOutcome =
  | { kind: "unsubscribed" }
  | { kind: "invalid" }
  | { kind: "rate_limited" }
  | { kind: "unavailable" }
  | { kind: "service_error" }
  | { kind: "offline" };
export type UnsubscribeTransport = (body: PreferencesRequest) => Promise<UnsubscribeOutcome>;

export const fetchUnsubscribeTransport: UnsubscribeTransport = async (body) => {
  const posted = await postJson("/api/preferences", body);
  if (posted.kind !== "response") return posted;
  const data = posted.data as PreferencesResponse | null;
  if (!data || typeof data !== "object") return { kind: "service_error" };
  if (posted.status === 200 && "status" in data && data.status === "unsubscribed") return { kind: "unsubscribed" };
  if (!("error" in data)) return { kind: "service_error" };
  switch (data.error) {
    case "link_invalid":
      return { kind: "invalid" };
    case "rate_limited":
      return { kind: "rate_limited" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return { kind: "service_error" };
  }
};
