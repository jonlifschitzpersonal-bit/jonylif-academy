import type pg from "pg";
import { sealPayload } from "../outbox/crypto.ts";
import { newToken } from "./tokens.ts";

/**
 * Emisión de enlaces de verificación (DEV-10, S05_P03 §6.1). Siempre dentro de la transacción del llamador
 * (alta o recuperación): revocar el enlace vigente, cancelar su correo pendiente, crear la verificación nueva
 * y encolar el correo forman una sola unidad. El token crudo solo queda cifrado en el outbox.
 */
export type LinkPolicy = {
  ttlMinutes: number;
  /** Espera mínima entre dos enlaces de la misma intención (evita rotar tokens ante reintentos o abuso). */
  cooldownSeconds: number;
  outboxKey: Buffer;
  /** Vigencia del enlace de baja que acompaña a cada correo de novedades (DEV-12). */
  unsubscribeDays: number;
};

export type IntentRef = { id: string; purpose: string; status: string };

export const VERIFICATION_EMAIL = "verification_email";
/** Correo de confirmación de novedades (DEV-12): otra clase de mensaje, con su enlace de baja. */
export const MARKETING_CONFIRMATION = "marketing_confirmation";

/**
 * Payload cifrado del outbox: el token de verificación y, en novedades, la credencial de baja (`u`).
 * El destinatario se lee del contacto al enviar.
 */
export type VerificationPayload = { t: string; u?: string };

export function outboxKindFor(purpose: string): string {
  return purpose === "marketing" ? MARKETING_CONFIRMATION : VERIFICATION_EMAIL;
}

export async function issueVerification(c: pg.ClientBase, intent: IntentRef, policy: LinkPolicy): Promise<void> {
  const kind = outboxKindFor(intent.purpose);
  await c.query(
    `update academy.verifications set revoked_at = now()
      where intent_id = $1 and used_at is null and revoked_at is null`,
    [intent.id],
  );
  await c.query(
    `update academy.outbox
        set status = 'cancelled', payload_encrypted = null, lease_until = null, last_error = 'superseded', updated_at = now()
      where intent_id = $1 and kind = $2 and status = 'pending'`,
    [intent.id, kind],
  );
  const { token, hash } = newToken();
  const v = await c.query<{ id: string }>(
    `insert into academy.verifications (intent_id, purpose, token_hash, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4::int))
     returning id`,
    [intent.id, intent.purpose, hash, policy.ttlMinutes],
  );
  const eventKey = `verify:${v.rows[0]!.id}`;
  const payload: VerificationPayload = { t: token };
  if (kind === MARKETING_CONFIRMATION) {
    // Credencial de baja propia de este correo: se acuña aquí para que los reintentos del envío (misma clave de
    // idempotencia) lleven exactamente el mismo contenido. Solo el hash queda en la base.
    const unsub = newToken();
    await c.query(
      `insert into academy.unsubscribe_credentials (contact_id, token_hash, expires_at)
       select contact_id, $2, now() + make_interval(days => $3::int) from academy.intents where id = $1`,
      [intent.id, unsub.hash, policy.unsubscribeDays],
    );
    payload.u = unsub.token;
  }
  await c.query(
    `insert into academy.outbox (event_key, kind, intent_id, payload_encrypted) values ($1, $2, $3, $4)`,
    [eventKey, kind, intent.id, sealPayload(policy.outboxKey, JSON.stringify(payload), eventKey)],
  );
}

/**
 * ¿Corresponde un enlace nuevo para una intención existente (recuperación o alta repetida)? Lo emite si sí.
 * - Curso confirmado: nada que confirmar; no cambia estado ni vuelve a registrar.
 * - Roadmap confirmado: un enlace nuevo prueba otra vez la posesión del correo (DEV-11 renueva el acceso).
 * - Novedades: solo pendiente (una confirmada no necesita enlace; una revocada se reabre con un pedido nuevo).
 * - Dentro de la espera mínima: no se rota el token.
 * La intención debe estar bloqueada (FOR UPDATE) por el llamador para serializar pedidos simultáneos.
 */
export async function requestNewLink(
  c: pg.ClientBase,
  intent: IntentRef,
  policy: LinkPolicy,
): Promise<"issued" | "cooldown" | "not_needed"> {
  if (intent.status === "confirmed" && intent.purpose !== "roadmap_delivery") return "not_needed";
  if (intent.status !== "confirmed" && intent.status !== "accepted_pending") return "not_needed";
  const recent = await c.query<{ recent: boolean }>(
    `select exists (select 1 from academy.verifications
                     where intent_id = $1 and created_at > now() - make_interval(secs => $2::int)) as recent`,
    [intent.id, policy.cooldownSeconds],
  );
  if (recent.rows[0]!.recent) return "cooldown";
  await issueVerification(c, intent, policy);
  return "issued";
}
