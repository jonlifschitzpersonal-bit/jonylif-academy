import type { EmailError, IntentRequest, IntentResponse } from "@/domain/intents/contract";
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

/** Transporte real: POST /api/intents. Un timeout o una respuesta inesperada se tratan como error del servicio. */
export const fetchTransport: IntentTransport = async (body, idempotencyKey) => {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { kind: "offline" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch("/api/intents", {
      method: "POST",
      headers: { "content-type": "application/json", [IDEMPOTENCY_HEADER]: idempotencyKey },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return typeof navigator !== "undefined" && navigator.onLine === false ? { kind: "offline" } : { kind: "service_error" };
  } finally {
    clearTimeout(timer);
  }
  let data: IntentResponse | null = null;
  try {
    data = (await res.json()) as IntentResponse;
  } catch {
    return { kind: "service_error" };
  }
  if (res.status === 202 && "status" in data && data.status === "accepted_pending") return { kind: "accepted" };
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
};
