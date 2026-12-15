import type { RequestablePurpose } from "@/domain/intents/contract";
import { withTransaction, type Db } from "@/server/db/client";
import { requestNewLink, type IntentRef, type LinkPolicy } from "@/server/verification/issue";
import { claimIdempotency, storeIdempotentResult, takeRateLimits, type RateBucket } from "./guards";
import { fingerprint } from "./keys";

/**
 * Recuperación «Solicitar otro enlace» (DEV-10, S05_P03 §6.1). Una transacción:
 * idempotencia → límites (también para correos que no existen) → buscar la intención del propósito exacto →
 * enlace nuevo si corresponde → resultado. La respuesta es siempre la misma: no revela si el correo está
 * registrado. Nunca crea contactos ni intenciones, ni cambia consentimiento o preferencias.
 */
export const RESEND_OPERATION = "intents.resend";

export type ResendLimits = { perOrigin10min: number; perEmailHour: number; globalDay: number };

export type ResendInput = {
  purpose: RequestablePurpose;
  emailKey: string;
  idempotencyKey: string;
  clientIp: string | null;
};

export type ResendResult =
  | { kind: "accepted"; replay: boolean }
  | { kind: "idempotency_conflict" }
  | { kind: "rate_limited"; retryAfter: number };

class Abort {
  readonly result: ResendResult;
  constructor(result: ResendResult) {
    this.result = result;
  }
}

export async function resendLink(
  db: Db,
  secret: string,
  limits: ResendLimits,
  input: ResendInput,
  links: LinkPolicy,
): Promise<ResendResult> {
  const keyHash = fingerprint(secret, "idempotency", RESEND_OPERATION, input.idempotencyKey);
  const payload = fingerprint(secret, "payload", RESEND_OPERATION, input.purpose, input.emailKey);
  const buckets: RateBucket[] = [
    { bucket: fingerprint(secret, "rate", RESEND_OPERATION, "global"), seconds: 86_400, max: limits.globalDay },
    {
      bucket: fingerprint(secret, "rate", RESEND_OPERATION, "email", input.purpose, input.emailKey),
      seconds: 3_600,
      max: limits.perEmailHour,
    },
  ];
  if (input.clientIp) {
    buckets.push({
      bucket: fingerprint(secret, "rate", RESEND_OPERATION, "origin", input.clientIp),
      seconds: 600,
      max: limits.perOrigin10min,
    });
  }

  try {
    return await withTransaction(db, async (c) => {
      const claim = await claimIdempotency(c, RESEND_OPERATION, keyHash, payload);
      if (claim === "conflict") return { kind: "idempotency_conflict" };
      if (claim === "replay") return { kind: "accepted", replay: true };

      const retryAfter = await takeRateLimits(c, buckets);
      if (retryAfter !== null) throw new Abort({ kind: "rate_limited", retryAfter });

      const found = await c.query<IntentRef>(
        `select i.id, i.purpose, i.status
           from academy.intents i join academy.contacts ct on ct.id = i.contact_id
          where ct.email_key = $1 and i.purpose = $2
          for update of i`,
        [input.emailKey, input.purpose],
      );
      if (found.rows[0]) await requestNewLink(c, found.rows[0], links);

      await storeIdempotentResult(c, RESEND_OPERATION, keyHash, { status: "accepted_pending" });
      return { kind: "accepted", replay: false };
    });
  } catch (e) {
    if (e instanceof Abort) return e.result;
    throw e;
  }
}
