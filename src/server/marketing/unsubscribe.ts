import { withTransaction, type Db } from "@/server/db/client";
import { takeRateLimits, type RateBucket } from "@/server/intents/guards";
import { fingerprint } from "@/server/intents/keys";
import { hashToken } from "@/server/verification/tokens";
import { withdrawMarketing } from "./consent";

/**
 * Baja de novedades por enlace (POST /api/preferences, DEV-12). Una transacción:
 * límite por origen (se conserva aunque la credencial no valga: freno a la prueba de credenciales) →
 * credencial vigente → baja idempotente.
 * La credencial no se consume: es reutilizable mientras esté vigente. La respuesta es la misma haya estado o no
 * suscrita la persona.
 */
export const UNSUBSCRIBE_OPERATION = "preferences.unsubscribe";

export type UnsubscribeInput = { token: string; noticeVersion: string; clientIp: string | null };
export type UnsubscribeResult = { kind: "unsubscribed" } | { kind: "invalid" } | { kind: "rate_limited"; retryAfter: number };

export async function unsubscribe(db: Db, secret: string, limitPerOrigin10min: number, input: UnsubscribeInput): Promise<UnsubscribeResult> {
  return withTransaction(db, async (c) => {
    if (input.clientIp) {
      const buckets: RateBucket[] = [
        { bucket: fingerprint(secret, "rate", UNSUBSCRIBE_OPERATION, "origin", input.clientIp), seconds: 600, max: limitPerOrigin10min },
      ];
      const retryAfter = await takeRateLimits(c, buckets);
      if (retryAfter !== null) return { kind: "rate_limited", retryAfter };
    }
    const found = await c.query<{ contact_id: string }>(
      `select contact_id from academy.unsubscribe_credentials where token_hash = $1 and expires_at > now()`,
      [hashToken(input.token)],
    );
    const cred = found.rows[0];
    if (!cred) return { kind: "invalid" };
    await withdrawMarketing(c, cred.contact_id, input.noticeVersion);
    return { kind: "unsubscribed" };
  });
}
