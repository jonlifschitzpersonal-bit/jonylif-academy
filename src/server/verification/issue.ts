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
};

export type IntentRef = { id: string; purpose: string; status: string };

export const VERIFICATION_EMAIL = "verification_email";

/** Payload cifrado del outbox: solo el token. El destinatario se lee del contacto al enviar. */
export type VerificationPayload = { t: string };

export async function issueVerification(c: pg.ClientBase, intent: IntentRef, policy: LinkPolicy): Promise<void> {
  await c.query(
    `update academy.verifications set revoked_at = now()
      where intent_id = $1 and used_at is null and revoked_at is null`,
    [intent.id],
  );
  await c.query(
    `update academy.outbox
        set status = 'cancelled', payload_encrypted = null, lease_until = null, last_error = 'superseded', updated_at = now()
      where intent_id = $1 and kind = $2 and status = 'pending'`,
    [intent.id, VERIFICATION_EMAIL],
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
  await c.query(
    `insert into academy.outbox (event_key, kind, intent_id, payload_encrypted) values ($1, $2, $3, $4)`,
    [eventKey, VERIFICATION_EMAIL, intent.id, sealPayload(policy.outboxKey, JSON.stringify(payload), eventKey)],
  );
}

/**
 * ¿Corresponde un enlace nuevo para una intención existente (recuperación o alta repetida)? Lo emite si sí.
 * - Curso confirmado: nada que confirmar; no cambia estado ni vuelve a registrar.
 * - Roadmap confirmado: un enlace nuevo prueba otra vez la posesión del correo (DEV-11 renueva el acceso).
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
