import type { LinkPurpose } from "@/domain/verification/link";
import { withTransaction, type Db } from "@/server/db/client";
import { openDeliverySession, type SessionPolicy } from "@/server/delivery/access";
import { takeRateLimits, type RateBucket } from "@/server/intents/guards";
import { fingerprint } from "@/server/intents/keys";
import { hashToken } from "./tokens";

/**
 * Confirmación explícita (POST /api/confirm, DEV-10, S05_P03 §6.1). Una transacción con bloqueo de fila:
 * - El token debe existir, ser del propósito que la persona ve, no estar usado ni revocado y no estar vencido
 *   (reloj de la base). Cualquier otro caso es «invalid», sin distinguir cuál.
 * - Se consume una sola vez: dos confirmaciones simultáneas esperan una a la otra y la segunda ve el token usado.
 * - Curso/roadmap pendiente → confirmada, con evidencia «confirmed» por enlace de correo. No toca marketing.
 * - Roadmap ya confirmado (enlace de recuperación) → se consume sin cambiar el estado y renueva el acceso.
 * - Roadmap con entrega abierta (DEV-11): en la MISMA transacción, derecho de acceso (uno por versión) y una
 *   sesión de descarga nueva. Un derecho revocado no se reabre: «session» null.
 * El contador por origen se conserva aunque el token sea inválido (freno a la prueba de tokens).
 */
export const CONFIRM_OPERATION = "verification.confirm";

export type ConfirmInput = { token: string; purpose: LinkPurpose; clientIp: string | null };
export type ConfirmResult =
  | { kind: "confirmed"; purpose: LinkPurpose; session: { token: string } | null }
  | { kind: "invalid" }
  | { kind: "rate_limited"; retryAfter: number };

export async function confirmToken(
  db: Db,
  secret: string,
  limitPerOrigin10min: number,
  input: ConfirmInput,
  delivery: SessionPolicy | null = null,
): Promise<ConfirmResult> {
  return withTransaction(db, async (c) => {
    if (input.clientIp) {
      const buckets: RateBucket[] = [
        { bucket: fingerprint(secret, "rate", CONFIRM_OPERATION, "origin", input.clientIp), seconds: 600, max: limitPerOrigin10min },
      ];
      const retryAfter = await takeRateLimits(c, buckets);
      if (retryAfter !== null) return { kind: "rate_limited", retryAfter };
    }

    const found = await c.query<{
      id: string;
      intent_id: string;
      purpose: string;
      used: boolean;
      revoked: boolean;
      live: boolean;
      status: string;
      contact_id: string;
      notice_version: string;
    }>(
      `select v.id, v.intent_id, v.purpose, v.used_at is not null as used, v.revoked_at is not null as revoked,
              v.expires_at > now() as live, i.status, i.contact_id, i.notice_version
         from academy.verifications v join academy.intents i on i.id = v.intent_id
        where v.token_hash = $1
        for update of v, i`,
      [hashToken(input.token)],
    );
    const v = found.rows[0];
    if (!v || v.purpose !== input.purpose || v.used || v.revoked || !v.live) return { kind: "invalid" };
    if (v.status !== "accepted_pending" && v.status !== "confirmed") return { kind: "invalid" };

    await c.query(`update academy.verifications set used_at = now() where id = $1`, [v.id]);
    if (v.status === "accepted_pending") {
      await c.query(`update academy.intents set status = 'confirmed', confirmed_at = now() where id = $1`, [v.intent_id]);
      await c.query(
        `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
         values ($1, $2, 'confirmed', $3, 'email_link')`,
        [v.contact_id, v.purpose, v.notice_version],
      );
    }
    const session =
      input.purpose === "roadmap_delivery" && delivery ? await openDeliverySession(c, v.intent_id, delivery) : null;
    return { kind: "confirmed", purpose: input.purpose, session };
  });
}
