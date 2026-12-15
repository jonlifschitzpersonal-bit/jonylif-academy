import { z } from "../zod.ts";
import { EMAIL_MAX, type EmailResult } from "@/domain/contacts/email";

/**
 * Contrato de POST /api/intents (DEV-09, S05_P03 §5). Compartido por servidor y formulario: solo tipos,
 * validación pura y textos; nada de credenciales ni acceso a datos.
 */

/** Propósitos que se pueden solicitar desde un formulario. `marketing` nunca se solicita solo (DEV-12). */
export const REQUESTABLE_PURPOSES = ["waitlist_course", "roadmap_delivery"] as const;
export type RequestablePurpose = (typeof REQUESTABLE_PURPOSES)[number];

/** Tamaño máximo del cuerpo: el payload legítimo ocupa unos 350 bytes. */
export const MAX_BODY_BYTES = 4096;

/** Clave de idempotencia: aleatoria del cliente (UUID). No es autenticación ni da derechos sobre nada. */
export const IDEMPOTENCY_HEADER = "idempotency-key";
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{16,128}$/;

export const intentRequestSchema = z.strictObject({
  purpose: z.enum(REQUESTABLE_PURPOSES),
  // El largo se acota aquí; el formato lo decide normalizeEmail con su motivo.
  email: z.string().max(EMAIL_MAX + 64),
  marketing: z.boolean(),
  notice_version: z.string().min(1).max(32),
  /**
   * Campaña de llegada (DEV-13), solo si la analítica del sitio está encendida. El navegador manda únicamente lo
   * que pasó la lista cerrada; el servidor la vuelve a filtrar y descarta lo que no reconoce. No entra en la
   * huella de idempotencia: no cambia la solicitud. Una campaña mal formada se descarta (nunca frena el alta).
   */
  campaign: z
    .strictObject({
      source: z.string().max(64),
      medium: z.string().max(64),
      campaign: z.string().max(64),
      content: z.string().max(64).optional(),
      term: z.string().max(64).optional(),
    })
    .optional()
    .catch(undefined),
});
export type IntentRequest = z.infer<typeof intentRequestSchema>;

export type EmailError = Exclude<EmailResult, { ok: true }>["reason"];

/** Respuestas públicas. Ninguna revela si el correo ya estaba registrado ni contiene datos de la persona. */
export type IntentResponse =
  | { status: "accepted_pending" }
  | { error: "validation"; fields: { email?: EmailError } }
  | { error: "invalid_request" }
  | { error: "notice_outdated" }
  | { error: "idempotency_conflict" }
  | { error: "rate_limited"; retry_after: number }
  | { error: "forbidden" }
  | { error: "unavailable" };

export const EMAIL_ERROR_TEXT: Record<EmailError, string> = {
  empty: "Escribe tu correo electrónico.",
  format: "Revisa el correo: debe tener la forma nombre@dominio.com.",
  too_long: "El correo es demasiado largo (máximo 254 caracteres).",
  unsupported:
    "Por ahora no admitimos direcciones con comillas, acentos u otros caracteres especiales, ni con una IP como dominio.",
};

/** POST /api/intents/resend (DEV-10): solo propósito y correo. Misma respuesta neutral que el alta. */
export const resendRequestSchema = z.strictObject({
  purpose: z.enum(REQUESTABLE_PURPOSES),
  email: z.string().max(EMAIL_MAX + 64),
});
export type ResendRequest = z.infer<typeof resendRequestSchema>;
