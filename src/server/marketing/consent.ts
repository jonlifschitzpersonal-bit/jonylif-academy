import type pg from "pg";
import { MARKETING_CONFIRMATION, requestNewLink, type IntentRef, type LinkPolicy } from "@/server/verification/issue";

/**
 * Consentimiento de novedades (DEV-12, ADR-0014; S05_P03 §8). Siempre dentro de la transacción del llamador.
 *
 * Estados de la preferencia (una fila por contacto, `marketing_preferences`):
 *   not_granted → pending (primer pedido) → opted_in (confirmación por su propio enlace) · cualquiera → opted_out
 * - Un pedido posterior a una baja NO cambia `opted_out`: la baja prevalece hasta que la persona confirme otra vez
 *   con un enlace nuevo. Así, ignorar ese correo (o que lo haya pedido un tercero) no borra la baja.
 * - El pedido vive en la intención `marketing` (una por contacto): pendiente mientras espera confirmación,
 *   confirmada con el alta y revocada con la baja. Un pedido nuevo reabre una intención revocada.
 * - El correo de confirmación sale solo cuando la dirección ya está probada (curso o guía confirmados): un correo
 *   por vez y sin gastar cupo en direcciones sin verificar (ADR-0014 §2).
 *
 * Orden de bloqueos, igual en todas las operaciones (evita interbloqueos): intención de curso/roadmap →
 * intención de marketing → verificación → preferencia.
 */
export type PreferenceState = "not_granted" | "pending" | "opted_in" | "opted_out";

/** Crea la fila de preferencia si falta (not_granted, sin evidencia) y la bloquea. */
export async function lockPreference(c: pg.ClientBase, contactId: string): Promise<{ state: PreferenceState; changed_at: Date }> {
  await c.query(`insert into academy.marketing_preferences (contact_id) values ($1) on conflict (contact_id) do nothing`, [contactId]);
  const r = await c.query<{ state: PreferenceState; changed_at: Date }>(
    `select state, changed_at from academy.marketing_preferences where contact_id = $1 for update`,
    [contactId],
  );
  return r.rows[0]!;
}

async function lockMarketingIntent(c: pg.ClientBase, contactId: string): Promise<IntentRef | null> {
  const r = await c.query<IntentRef>(
    `select id, purpose, status from academy.intents where contact_id = $1 and purpose = 'marketing' for update`,
    [contactId],
  );
  return r.rows[0] ?? null;
}

async function addressProven(c: pg.ClientBase, contactId: string): Promise<boolean> {
  const r = await c.query<{ ok: boolean }>(
    `select exists (select 1 from academy.intents
                     where contact_id = $1 and purpose <> 'marketing' and status = 'confirmed') as ok`,
    [contactId],
  );
  return r.rows[0]!.ok;
}

/**
 * Casilla marcada en un formulario (pedido explícito, ya registrado como `consent_event` «requested»).
 * Devuelve qué pasó con el correo de confirmación.
 */
export async function requestMarketing(
  c: pg.ClientBase,
  contactId: string,
  noticeVersion: string,
  requestedEventId: string,
  policy: LinkPolicy,
): Promise<"already_opted_in" | "waiting_address" | "issued" | "cooldown" | "not_needed"> {
  const created = await c.query<IntentRef>(
    `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'marketing', $2, 'web')
     on conflict (contact_id, purpose) do nothing
     returning id, purpose, status`,
    [contactId, noticeVersion],
  );
  const intent = created.rows[0] ?? (await lockMarketingIntent(c, contactId))!;
  const pref = await lockPreference(c, contactId);
  if (pref.state === "opted_in") return "already_opted_in";

  // Pedido explícito posterior: reabre una intención revocada (baja) o vencida.
  if (intent.status !== "accepted_pending") {
    await c.query(`update academy.intents set status = 'accepted_pending', confirmed_at = null where id = $1`, [intent.id]);
    intent.status = "accepted_pending";
  }
  if (pref.state !== "opted_out") {
    await c.query(
      `update academy.marketing_preferences
          set state = 'pending', notice_version = $2, evidence_event_id = $3, changed_at = now()
        where contact_id = $1`,
      [contactId, noticeVersion, requestedEventId],
    );
  }
  if (!(await addressProven(c, contactId))) return "waiting_address";
  return requestNewLink(c, intent, policy);
}

/**
 * Tras confirmar curso o guía (la dirección quedó probada): si hay un pedido de novedades que todavía no tuvo su
 * correo, lo emite ahora. Nunca rota un enlace ya enviado para el pedido vigente (eso es «pedir otro»).
 */
export async function issueMarketingAfterAddressProof(c: pg.ClientBase, contactId: string, policy: LinkPolicy): Promise<boolean> {
  const intent = await lockMarketingIntent(c, contactId);
  if (!intent || intent.status !== "accepted_pending") return false;
  const sent = await c.query<{ sent: boolean }>(
    `select exists (
       select 1 from academy.verifications v
        where v.intent_id = $1
          and v.created_at >= (select max(occurred_at) from academy.consent_events
                                where contact_id = $2 and purpose = 'marketing' and choice = 'requested')) as sent`,
    [intent.id, contactId],
  );
  if (sent.rows[0]!.sent) return false;
  return (await requestNewLink(c, intent, policy)) === "issued";
}

/**
 * Confirmación por el enlace de novedades. La intención y la verificación ya están bloqueadas por el llamador.
 * - Si hubo una baja DESPUÉS de emitirse este enlace, el enlace no vale (la baja prevalece frente a un replay).
 * - Registra «confirmed» con la versión del aviso del último pedido y pasa la preferencia a opted_in.
 */
export async function confirmMarketing(
  c: pg.ClientBase,
  v: { intent_id: string; contact_id: string; created_at: Date },
): Promise<boolean> {
  const pref = await lockPreference(c, v.contact_id);
  if (pref.state === "opted_out" && pref.changed_at >= v.created_at) return false;
  const req = await c.query<{ notice_version: string }>(
    `select notice_version from academy.consent_events
      where contact_id = $1 and purpose = 'marketing' and choice = 'requested'
      order by occurred_at desc limit 1`,
    [v.contact_id],
  );
  const notice = req.rows[0]?.notice_version;
  if (!notice) return false;
  await c.query(`update academy.intents set status = 'confirmed', confirmed_at = now() where id = $1`, [v.intent_id]);
  const ev = await c.query<{ id: string }>(
    `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
     values ($1, 'marketing', 'confirmed', $2, 'email_link') returning id`,
    [v.contact_id, notice],
  );
  await c.query(
    `update academy.marketing_preferences
        set state = 'opted_in', notice_version = $2, evidence_event_id = $3, changed_at = now()
      where contact_id = $1`,
    [v.contact_id, notice, ev.rows[0]!.id],
  );
  return true;
}

/**
 * Baja de novedades. Idempotente: si ya estaba de baja y no había nada pendiente, no escribe nada.
 * Revoca enlaces vigentes y cancela correos pendientes de novedades (la baja prevalece). No toca curso, guía,
 * otros consentimientos ni datos del contacto.
 */
export async function withdrawMarketing(c: pg.ClientBase, contactId: string, noticeVersion: string): Promise<"withdrawn" | "unchanged"> {
  const intent = await lockMarketingIntent(c, contactId);
  let pendingRequest = false;
  if (intent) {
    await c.query(
      `update academy.verifications set revoked_at = now() where intent_id = $1 and used_at is null and revoked_at is null`,
      [intent.id],
    );
    await c.query(
      `update academy.outbox
          set status = 'cancelled', payload_encrypted = null, lease_until = null, last_error = 'unsubscribed', updated_at = now()
        where intent_id = $1 and kind = $2 and status = 'pending'`,
      [intent.id, MARKETING_CONFIRMATION],
    );
    if (intent.status === "accepted_pending" || intent.status === "confirmed") {
      pendingRequest = intent.status === "accepted_pending";
      await c.query(`update academy.intents set status = 'revoked', confirmed_at = null where id = $1`, [intent.id]);
    }
  }
  const pref = await lockPreference(c, contactId);
  if (pref.state === "opted_out" && !pendingRequest) return "unchanged";
  const ev = await c.query<{ id: string }>(
    `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
     values ($1, 'marketing', 'withdrawn', $2, 'unsubscribe_link') returning id`,
    [contactId, noticeVersion],
  );
  await c.query(
    `update academy.marketing_preferences
        set state = 'opted_out', notice_version = $2, evidence_event_id = $3, changed_at = now()
      where contact_id = $1`,
    [contactId, noticeVersion, ev.rows[0]!.id],
  );
  return "withdrawn";
}
