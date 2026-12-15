import type { Db } from "@/server/db/client";
import { withTransaction } from "@/server/db/client";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { fingerprint } from "./keys";

/**
 * Alta de una solicitud (DEV-09, S05_P03 §4–5). Una sola transacción:
 * idempotencia → límites de frecuencia → contacto → intención → evidencia de consentimiento → resultado.
 * Si algo falla o se supera un límite, se revierte todo: no queda alta, contador ni clave a medias.
 *
 * DEV-10 agrega, en esta misma transacción, la emisión de la verificación y el outbox del correo.
 */
export const CREATE_OPERATION = "intents.create";
const IDEMPOTENCY_TTL = "24 hours";

export type IntentLimits = { perOrigin10min: number; perEmailHour: number; globalDay: number };

export type CreateIntentInput = {
  purpose: RequestablePurpose;
  /** Email ya normalizado y su clave de deduplicación (src/domain/contacts/email.ts). */
  email: string;
  emailKey: string;
  marketing: boolean;
  noticeVersion: string;
  idempotencyKey: string;
  /** IP del cliente según el proxy de confianza; null si no hay proxy configurado. Nunca se guarda en claro. */
  clientIp: string | null;
};

export type CreateIntentResult =
  | { kind: "accepted"; replay: boolean }
  | { kind: "idempotency_conflict" }
  | { kind: "rate_limited"; retryAfter: number };

/** Señal interna para revertir la transacción devolviendo un resultado (no es un error del servicio). */
class Abort {
  readonly result: CreateIntentResult;
  constructor(result: CreateIntentResult) {
    this.result = result;
  }
}

const ACCEPTED_RESULT = { status: "accepted_pending" } as const;

export async function createIntent(
  db: Db,
  secret: string,
  limits: IntentLimits,
  input: CreateIntentInput,
): Promise<CreateIntentResult> {
  const keyHash = fingerprint(secret, "idempotency", CREATE_OPERATION, input.idempotencyKey);
  const payload = fingerprint(secret, "payload", input.purpose, input.emailKey, String(input.marketing), input.noticeVersion);

  const buckets: { bucket: Buffer; seconds: number; max: number }[] = [
    // Orden fijo (global primero) en todas las transacciones: sin interbloqueos entre contadores.
    { bucket: fingerprint(secret, "rate", CREATE_OPERATION, "global"), seconds: 86_400, max: limits.globalDay },
    {
      bucket: fingerprint(secret, "rate", CREATE_OPERATION, "email", input.purpose, input.emailKey),
      seconds: 3_600,
      max: limits.perEmailHour,
    },
  ];
  if (input.clientIp) {
    buckets.push({
      bucket: fingerprint(secret, "rate", CREATE_OPERATION, "origin", input.clientIp),
      seconds: 600,
      max: limits.perOrigin10min,
    });
  }

  try {
    return await withTransaction(db, async (c) => {
      // 1. Idempotencia. Una clave vencida se descarta; una clave en uso por otra transacción espera a que termine.
      await c.query(
        `delete from academy.request_idempotency where operation = $1 and key_hash = $2 and expires_at <= now()`,
        [CREATE_OPERATION, keyHash],
      );
      const claimed = await c.query(
        `insert into academy.request_idempotency (operation, key_hash, fingerprint, expires_at)
         values ($1, $2, $3, now() + interval '${IDEMPOTENCY_TTL}')
         on conflict (operation, key_hash) do nothing`,
        [CREATE_OPERATION, keyHash, payload],
      );
      if (claimed.rowCount === 0) {
        const prev = await c.query<{ fingerprint: Buffer; result: unknown }>(
          `select fingerprint, result from academy.request_idempotency where operation = $1 and key_hash = $2`,
          [CREATE_OPERATION, keyHash],
        );
        const row = prev.rows[0];
        if (!row || !row.fingerprint.equals(payload)) return { kind: "idempotency_conflict" };
        if (row.result === null) throw new Error("idempotency row without result");
        // Mismo pedido repetido (doble clic, reintento tras timeout): mismo efecto, sin escribir nada más.
        return { kind: "accepted", replay: true };
      }

      // 2. Límites de frecuencia: contador atómico por ventana fija. Si se supera, se revierte todo.
      for (const b of buckets) {
        const r = await c.query<{ count: number; retry_after: number }>(
          `insert into academy.rate_limits (bucket, window_start, count, expires_at)
           select $1, w.start, 1, w.start + make_interval(secs => $2::int)
             from (select to_timestamp(floor(extract(epoch from now()) / $2::int) * $2::int) as start) w
           on conflict (bucket, window_start) do update set count = academy.rate_limits.count + 1
           returning count, ceil(extract(epoch from (expires_at - now())))::int as retry_after`,
          [b.bucket, b.seconds],
        );
        const row = r.rows[0]!;
        if (row.count > b.max) throw new Abort({ kind: "rate_limited", retryAfter: Math.max(1, row.retry_after) });
      }

      // 3. Contacto: deduplicado por email_key. Nunca se cambia el email ni el nombre de uno existente.
      const contact = await c.query<{ id: string }>(
        `insert into academy.contacts (email, email_key) values ($1, $2)
         on conflict (email_key) do update set updated_at = academy.contacts.updated_at
         returning id`,
        [input.email, input.emailKey],
      );
      const contactId = contact.rows[0]!.id;

      // 4. Intención del propósito exacto. Si ya existe, respuesta neutral sin cambios (el reenvío es DEV-10).
      const intent = await c.query(
        `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, $2, $3, 'web')
         on conflict (contact_id, purpose) do nothing`,
        [contactId, input.purpose, input.noticeVersion],
      );
      if (intent.rowCount === 1) {
        await c.query(
          `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
           values ($1, $2, 'requested', $3, 'web_form')`,
          [contactId, input.purpose, input.noticeVersion],
        );
      }

      // 5. Novedades: solo evidencia de la solicitud. No cambia la preferencia ni suscribe (DEV-12 la confirma).
      //    Casilla sin marcar: no se registra nada ni se revoca un consentimiento previo.
      if (input.marketing) {
        await c.query(
          `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
           values ($1, 'marketing', 'requested', $2, 'web_form')`,
          [contactId, input.noticeVersion],
        );
      }

      // 6. Resultado reutilizable por los reintentos con la misma clave. Sin datos de la persona.
      await c.query(`update academy.request_idempotency set result = $3 where operation = $1 and key_hash = $2`, [
        CREATE_OPERATION,
        keyHash,
        JSON.stringify(ACCEPTED_RESULT),
      ]);
      return { kind: "accepted", replay: false };
    });
  } catch (e) {
    if (e instanceof Abort) return e.result;
    throw e;
  }
}

/** Limpieza acotada de contadores y claves vencidas. Fuera de la transacción del alta; si falla, no afecta. */
export async function pruneExpired(db: Db): Promise<void> {
  await db.query(
    `delete from academy.rate_limits where ctid in (select ctid from academy.rate_limits where expires_at < now() limit 100)`,
  );
  await db.query(
    `delete from academy.request_idempotency
      where ctid in (select ctid from academy.request_idempotency where expires_at < now() limit 100)`,
  );
}
