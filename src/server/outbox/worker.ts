import type { Db } from "../db/client.ts";
import { withTransaction } from "../db/client.ts";
import { confirmLink, unsubscribeLink, type LinkPurpose } from "../../domain/verification/link.ts";
import { marketingConfirmationEmail, verificationEmail, type RenderedEmail } from "../email/templates.ts";
import type { EmailSender, SendResult } from "../email/types.ts";
import { fingerprint } from "../intents/keys.ts";
import { MARKETING_CONFIRMATION, VERIFICATION_EMAIL, type VerificationPayload } from "../verification/issue.ts";
import { hashToken, TOKEN_RE } from "../verification/tokens.ts";
import { openPayload } from "./crypto.ts";

/**
 * Procesador del outbox de correos de verificación (DEV-10, S05_P03 §6.2) y de confirmación de novedades (DEV-12). Nunca corre dentro de una
 * petición web: lo ejecuta un script (`npm run outbox:work`) y, en staging, un timer dedicado (DEV-15).
 *
 * Estados (columna `status` de ADR-0010 → estado de P03):
 *   pending con attempts = 0 → queued · pending con attempts > 0 → retry_scheduled · processing → lease activo
 *   sent → provider_accepted (el proveedor lo aceptó; no prueba que llegó al buzón) · failed → dead_letter
 *   cancelled → ya no corresponde enviarlo (enlace reemplazado, usado o vencido)
 *
 * - Reserva filas con `FOR UPDATE SKIP LOCKED` y un lease: dos procesadores no toman el mismo mensaje y un
 *   lease vencido (procesador caído) se recupera. El cierre exige seguir siendo el dueño del lease.
 * - Antes de enviar: el enlace debe seguir vigente con margen, sin usar ni revocar, y la intención pendiente
 *   (o roadmap confirmado, recuperación). Si no, se cancela: no se envían enlaces obsoletos.
 * - Novedades: además MARKETING_ENABLED (gate verificado también aquí, no solo en la web) y la credencial de baja
 *   en el payload. Una baja revoca el enlace, así que su correo pendiente se cancela.
 * - Tope propio diario y mensual (UTC) antes de llamar al proveedor; al llegar, frena sin dar por fallido.
 * - Reintentos acotados con backoff exponencial y jitter, respetando Retry-After, con la MISMA clave de envío.
 * - En estado terminal se borra el payload cifrado. El error guardado es un código corto, sin datos.
 */
export type WorkerConfig = {
  sender: EmailSender;
  outboxKey: Buffer;
  secret: string;
  origin: string;
  ttlMinutes: number;
  sendLimitDay: number;
  sendLimitMonth: number;
  /** Gate de novedades: apagado, sus correos pendientes se cancelan en lugar de enviarse. */
  marketingEnabled: boolean;
  maxAttempts?: number;
  leaseSeconds?: number;
  /** No enviar un enlace al que le queda menos que esto: llegaría vencido. */
  minRemainingSeconds?: number;
  random?: () => number;
};

export type WorkerSummary = { claimed: number; sent: number; retried: number; failed: number; cancelled: number; deferred: number };

type Claimed = { id: string; event_key: string; kind: string; attempts: number; payload_encrypted: Buffer | null; lease: string };

const DEFAULTS = { maxAttempts: 5, leaseSeconds: 120, minRemainingSeconds: 120 };

/** Espera antes del intento n+1: 30 s · 2^n, tope 15 min, jitter ±20 %; nunca menos que Retry-After. */
export function backoffSeconds(attempts: number, retryAfter: number | undefined, random: () => number = Math.random): number {
  const base = Math.min(900, 30 * 2 ** Math.max(0, attempts));
  const jittered = Math.round(base * (0.8 + 0.4 * random()));
  return Math.max(jittered, retryAfter ?? 0, 1);
}

export async function processOutbox(db: Db, cfg: WorkerConfig, batch = 20): Promise<WorkerSummary> {
  const opts = { ...DEFAULTS, ...cfg };
  const summary: WorkerSummary = { claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0, deferred: 0 };

  const { rows } = await db.query<Claimed>(
    `with due as (
       select id from academy.outbox
        where kind = any($1::text[])
          and ((status = 'pending' and next_attempt_at <= now()) or (status = 'processing' and lease_until < now()))
        order by next_attempt_at
        limit $2
        for update skip locked)
     update academy.outbox o
        set status = 'processing', lease_until = now() + make_interval(secs => $3::int), updated_at = now()
       from due where o.id = due.id
     returning o.id, o.event_key, o.kind, o.attempts, o.payload_encrypted, o.lease_until::text as lease`,
    [[VERIFICATION_EMAIL, MARKETING_CONFIRMATION], batch, opts.leaseSeconds],
  );
  summary.claimed = rows.length;

  for (const row of rows) {
    const outcome = await processOne(db, opts, row);
    summary[outcome]++;
  }
  return summary;
}

type Outcome = "sent" | "retried" | "failed" | "cancelled" | "deferred";

async function processOne(db: Db, cfg: WorkerConfig & typeof DEFAULTS, row: Claimed): Promise<Outcome> {
  const payload = row.payload_encrypted ? openPayload(cfg.outboxKey, row.payload_encrypted, row.event_key) : null;
  const marketing = row.kind === MARKETING_CONFIRMATION;
  let token: string | null = null;
  let unsub: string | null = null;
  try {
    const parsed = payload ? (JSON.parse(payload) as Partial<VerificationPayload>) : null;
    if (parsed && typeof parsed.t === "string" && TOKEN_RE.test(parsed.t)) token = parsed.t;
    if (parsed && typeof parsed.u === "string" && TOKEN_RE.test(parsed.u)) unsub = parsed.u;
  } catch {
    token = null;
  }
  if (!token || (marketing && !unsub)) return finish(db, row, "failed", { error: "payload_unreadable" });
  if (marketing && !cfg.marketingEnabled) return finish(db, row, "cancelled", { error: "gate_closed" });

  const check = await db.query<{ purpose: LinkPurpose; status: string; usable: boolean; fresh: boolean; email: string }>(
    `select v.purpose, i.status,
            (v.used_at is null and v.revoked_at is null) as usable,
            v.expires_at > now() + make_interval(secs => $2::int) as fresh,
            ct.email
       from academy.verifications v
       join academy.intents i on i.id = v.intent_id
       join academy.contacts ct on ct.id = i.contact_id
      where v.token_hash = $1`,
    [hashToken(token), cfg.minRemainingSeconds],
  );
  const v = check.rows[0];
  if (!v || !v.usable) return finish(db, row, "cancelled", { error: "superseded" });
  if (!v.fresh) return finish(db, row, "cancelled", { error: "expired_before_send" });
  if ((v.purpose === "marketing") !== marketing) return finish(db, row, "failed", { error: "payload_unreadable" });
  const pendingOrReaccess = v.status === "accepted_pending" || (v.status === "confirmed" && v.purpose === "roadmap_delivery");
  if (!pendingOrReaccess) return finish(db, row, "cancelled", { error: "not_needed" });

  // Tope propio: se reserva el envío antes de llamar al proveedor (conservador: un fallo también cuenta).
  const quota = await reserveSendQuota(db, cfg);
  if (quota !== null) return finish(db, row, "deferred", { nextAttemptAt: quota });

  const link = confirmLink(cfg.origin, v.purpose, token);
  const email: RenderedEmail =
    v.purpose === "marketing"
      ? marketingConfirmationEmail({ link, unsubscribeLink: unsubscribeLink(cfg.origin, unsub!), origin: cfg.origin, ttlMinutes: cfg.ttlMinutes })
      : verificationEmail({ purpose: v.purpose, link, origin: cfg.origin, ttlMinutes: cfg.ttlMinutes });
  let result: SendResult;
  try {
    result = await cfg.sender({ to: v.email, ...email, idempotencyKey: row.event_key });
  } catch {
    result = { kind: "retry", reason: "adapter_error" };
  }

  const attempts = row.attempts + 1;
  switch (result.kind) {
    case "accepted":
      return finish(db, row, "sent", { attempts, providerId: result.providerId });
    case "permanent":
      return finish(db, row, "failed", { attempts, error: result.reason });
    case "retry":
    case "quota": {
      if (attempts >= cfg.maxAttempts) return finish(db, row, "failed", { attempts, error: `${result.reason}:max_attempts` });
      const wait =
        result.kind === "quota"
          ? Math.max(result.retryAfterSeconds ?? 3600, 3600)
          : backoffSeconds(row.attempts, result.retryAfterSeconds, cfg.random);
      return finish(db, row, "retried", { attempts, error: result.reason, retryInSeconds: wait });
    }
  }
}

/**
 * Cierra el mensaje solo si este procesador sigue siendo dueño del lease (si venció y otro lo tomó, no pisa).
 * Estados terminales borran el payload cifrado.
 */
async function finish(
  db: Db,
  row: Claimed,
  outcome: Outcome,
  o: { attempts?: number; error?: string; providerId?: string; retryInSeconds?: number; nextAttemptAt?: string },
): Promise<Outcome> {
  const status = { sent: "sent", failed: "failed", cancelled: "cancelled", retried: "pending", deferred: "pending" }[outcome];
  const terminal = outcome === "sent" || outcome === "failed" || outcome === "cancelled";
  await db.query(
    `update academy.outbox
        set status = $3,
            attempts = $4,
            lease_until = null,
            provider_message_id = coalesce($5, provider_message_id),
            last_error = $6,
            payload_encrypted = case when $7::boolean then null else payload_encrypted end,
            next_attempt_at = case
              when $8::timestamptz is not null then $8::timestamptz
              when $9::int is not null then now() + make_interval(secs => $9::int)
              else next_attempt_at end,
            updated_at = now()
      where id = $1 and status = 'processing' and lease_until = $2::timestamptz`,
    [
      row.id,
      row.lease,
      status,
      o.attempts ?? row.attempts,
      o.providerId ?? null,
      o.error ? o.error.slice(0, 300) : outcome === "deferred" ? "send_limit_reached" : null,
      terminal,
      o.nextAttemptAt ?? null,
      o.retryInSeconds ?? null,
    ],
  );
  return outcome;
}

/**
 * Reserva un envío en los contadores diario y mensual (ventanas UTC, como la cuota del proveedor).
 * null si hay cupo; si no, el inicio de la próxima ventana disponible (texto timestamptz).
 */
async function reserveSendQuota(db: Db, cfg: WorkerConfig): Promise<string | null> {
  return withTransaction(db, async (c) => {
    const windows = [
      { bucket: fingerprint(cfg.secret, "send", "day"), unit: "day", max: cfg.sendLimitDay },
      { bucket: fingerprint(cfg.secret, "send", "month"), unit: "month", max: cfg.sendLimitMonth },
    ];
    for (const w of windows) {
      const r = await c.query<{ count: number; next_window: string }>(
        `insert into academy.rate_limits (bucket, window_start, count, expires_at)
         select $1, s.start, 1, s.start + ('1 ' || $2)::interval
           from (select date_trunc($2, now() at time zone 'UTC') at time zone 'UTC' as start) s
         on conflict (bucket, window_start) do update set count = academy.rate_limits.count + 1
         returning count, expires_at::text as next_window`,
        [w.bucket, w.unit],
      );
      const row = r.rows[0]!;
      // Se revierte toda la reserva: un envío que no se hace no consume cupo.
      if (row.count > w.max) throw new QuotaReached(row.next_window);
    }
    return null;
  }).catch((e: unknown) => {
    if (e instanceof QuotaReached) return e.nextWindow;
    throw e;
  });
}

class QuotaReached {
  readonly nextWindow: string;
  constructor(nextWindow: string) {
    this.nextWindow = nextWindow;
  }
}
