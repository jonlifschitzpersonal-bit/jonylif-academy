import type { EmailMessage, EmailSender, SendResult } from "./types.ts";

/**
 * Adaptador Resend (DEV-10). DESACTIVADO: solo se usa con EMAIL_MODE=resend, que exige aprobación, dominio
 * verificado, DNS y credencial (gate Captación, DEV-15). Sin SDK: una llamada HTTPS a POST /emails.
 * - Envía `Idempotency-Key` (Resend la recuerda 24 h): un reintento del mismo mensaje no lo duplica.
 * - 429 por cuota diaria/mensual → «quota»; 429 por frecuencia, 5xx, timeout o red → «retry».
 * - Otros 4xx (incluido 409 por clave reutilizada con otro contenido) → «permanent».
 * - El error guardado es un código corto; nunca el cuerpo de la respuesta ni la dirección.
 */
const ENDPOINT = "https://api.resend.com/emails";

export function createResendSender(opts: {
  apiKey: string;
  from: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): EmailSender {
  const doFetch = opts.fetch ?? fetch;
  return async (message: EmailMessage): Promise<SendResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 10_000);
    let res: Response;
    try {
      res = await doFetch(ENDPOINT, {
        method: "POST",
        headers: {
          authorization: `Bearer ${opts.apiKey}`,
          "content-type": "application/json",
          "idempotency-key": message.idempotencyKey,
        },
        body: JSON.stringify({
          from: opts.from,
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: controller.signal,
      });
    } catch {
      return { kind: "retry", reason: controller.signal.aborted ? "timeout" : "network" };
    } finally {
      clearTimeout(timer);
    }

    let body: { id?: unknown; name?: unknown } = {};
    try {
      body = (await res.json()) as typeof body;
    } catch {
      // cuerpo vacío o no JSON: se decide solo por el estado
    }
    const retryAfter = parseRetryAfter(res.headers.get("retry-after"));
    const name = typeof body.name === "string" && /^[a-z_]{1,64}$/.test(body.name) ? body.name : null;

    if (res.ok && typeof body.id === "string" && body.id.length <= 128) return { kind: "accepted", providerId: body.id };
    if (res.ok) return { kind: "retry", reason: "unexpected_response" };
    if (res.status === 429) {
      const quota = name === "daily_quota_exceeded" || name === "monthly_quota_exceeded";
      const reason = name ?? "http_429";
      return quota
        ? { kind: "quota", reason, ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}) }
        : { kind: "retry", reason, ...(retryAfter ? { retryAfterSeconds: retryAfter } : {}) };
    }
    if (res.status >= 500) return { kind: "retry", reason: `http_${res.status}` };
    return { kind: "permanent", reason: name ?? `http_${res.status}` };
  };
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value || !/^[0-9]{1,6}$/.test(value.trim())) return undefined;
  const n = Number(value.trim());
  return n > 0 ? n : undefined;
}
