import type { LinkPurpose } from "@/domain/verification/link";
import { loadAttribution, recordInTransaction, type AnalyticsContext } from "@/server/analytics/record";
import { withTransaction, type Db } from "@/server/db/client";
import { openDeliverySession, type SessionPolicy } from "@/server/delivery/access";
import { takeRateLimits, type RateBucket } from "@/server/intents/guards";
import { fingerprint } from "@/server/intents/keys";
import { confirmMarketing, issueMarketingAfterAddressProof } from "@/server/marketing/consent";
import type { LinkPolicy } from "./issue";
import { hashToken } from "./tokens";

/**
 * Confirmación explícita (POST /api/confirm, DEV-10, S05_P03 §6.1). Una transacción con bloqueo de fila:
 * - El token debe existir, ser del propósito que la persona ve, no estar usado ni revocado y no estar vencido
 *   (reloj de la base). Cualquier otro caso es «invalid», sin distinguir cuál.
 * - Se consume una sola vez: dos confirmaciones simultáneas esperan una a la otra y la segunda ve el token usado.
 * - Bloqueo en el mismo orden que alta, recuperación y baja: primero la intención, después la verificación
 *   (DEV-12; antes era al revés y un pedido de otro enlace simultáneo podía interbloquearse).
 * - Curso/roadmap pendiente → confirmada, con evidencia «confirmed» por enlace de correo. No suscribe a novedades:
 *   si había un pedido de novedades esperando la prueba de la dirección, solo emite SU correo de confirmación.
 * - Roadmap ya confirmado (enlace de recuperación) → se consume sin cambiar el estado y renueva el acceso.
 * - Roadmap con entrega abierta (DEV-11): en la MISMA transacción, derecho de acceso (uno por versión) y una
 *   sesión de descarga nueva. Un derecho revocado no se reabre: «session» null.
 * - Novedades (DEV-12): pendiente → opted_in, salvo que una baja posterior al enlace lo haya dejado sin efecto.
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
  /** Política de enlaces si las novedades están abiertas (MARKETING_ENABLED); null = no se emite su correo. */
  marketing: LinkPolicy | null = null,
  /** Analítica (DEV-13): null = apagada. El evento sale solo con la transición real y nunca revierte la confirmación. */
  analytics: AnalyticsContext | null = null,
): Promise<ConfirmResult> {
  return withTransaction(db, async (c) => {
    if (input.clientIp) {
      const buckets: RateBucket[] = [
        { bucket: fingerprint(secret, "rate", CONFIRM_OPERATION, "origin", input.clientIp), seconds: 600, max: limitPerOrigin10min },
      ];
      const retryAfter = await takeRateLimits(c, buckets);
      if (retryAfter !== null) return { kind: "rate_limited", retryAfter };
    }

    const hash = hashToken(input.token);
    const ref = await c.query<{ intent_id: string }>(`select intent_id from academy.verifications where token_hash = $1`, [hash]);
    if (!ref.rows[0]) return { kind: "invalid" };
    const intent = await c.query<{ status: string; contact_id: string; notice_version: string; cohort_date: string }>(
      `select status, contact_id, notice_version,
              to_char(requested_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') as cohort_date
         from academy.intents where id = $1 for update`,
      [ref.rows[0].intent_id],
    );
    const found = await c.query<{
      id: string;
      intent_id: string;
      purpose: string;
      used: boolean;
      revoked: boolean;
      live: boolean;
      created_at: Date;
    }>(
      `select id, intent_id, purpose, used_at is not null as used, revoked_at is not null as revoked,
              expires_at > now() as live, created_at
         from academy.verifications
        where token_hash = $1
        for update`,
      [hash],
    );
    const v = found.rows[0];
    const i = intent.rows[0];
    if (!v || !i || v.purpose !== input.purpose || v.used || v.revoked || !v.live) return { kind: "invalid" };
    if (i.status !== "accepted_pending" && i.status !== "confirmed") return { kind: "invalid" };

    if (v.purpose === "marketing") {
      if (i.status !== "accepted_pending") return { kind: "invalid" };
      if (!(await confirmMarketing(c, { intent_id: v.intent_id, contact_id: i.contact_id, created_at: v.created_at }))) {
        return { kind: "invalid" };
      }
      await c.query(`update academy.verifications set used_at = now() where id = $1`, [v.id]);
      // Opt-in solo por la confirmación de su propio enlace; sin campaña ni cohorte (no se cruza con otros propósitos).
      await recordInTransaction(c, analytics, { name: "marketing_opt_in" });
      return { kind: "confirmed", purpose: input.purpose, session: null };
    }

    await c.query(`update academy.verifications set used_at = now() where id = $1`, [v.id]);
    if (i.status === "accepted_pending") {
      await c.query(`update academy.intents set status = 'confirmed', confirmed_at = now() where id = $1`, [v.intent_id]);
      await c.query(
        `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
         values ($1, $2, 'confirmed', $3, 'email_link')`,
        [i.contact_id, v.purpose, i.notice_version],
      );
      // Única por intención: la transición pendiente → confirmada ocurre una vez (fila bloqueada).
      await recordInTransaction(c, analytics, {
        name: v.purpose === "waitlist_course" ? "waitlist_signup_confirmed" : "roadmap_email_confirmed",
        cohortDate: i.cohort_date,
        attribution: await loadAttribution(c, analytics, v.intent_id),
      });
    }
    const session =
      input.purpose === "roadmap_delivery" && delivery ? await openDeliverySession(c, v.intent_id, delivery) : null;
    if (marketing) await issueMarketingAfterAddressProof(c, i.contact_id, marketing);
    return { kind: "confirmed", purpose: input.purpose, session };
  });
}
