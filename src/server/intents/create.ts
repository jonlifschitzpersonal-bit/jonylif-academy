import type { Db } from "@/server/db/client";
import { withTransaction } from "@/server/db/client";
import type { Attribution } from "@/domain/analytics/campaigns";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { recordInTransaction, saveAttribution, type AnalyticsContext } from "@/server/analytics/record";
import { requestMarketing } from "@/server/marketing/consent";
import { issueVerification, requestNewLink, type IntentRef, type LinkPolicy } from "@/server/verification/issue";
import { claimIdempotency, storeIdempotentResult, takeRateLimits, type RateBucket } from "./guards";
import { fingerprint } from "./keys";

/**
 * Alta de una solicitud (DEV-09/10, S05_P03 §4–6). Una sola transacción:
 * idempotencia → límites de frecuencia → contacto → intención → evidencia de consentimiento →
 * verificación + correo en el outbox → resultado.
 * Si algo falla o se supera un límite, se revierte todo: no queda alta, enlace, correo ni contador a medias.
 */
export const CREATE_OPERATION = "intents.create";

export type IntentLimits = { perOrigin10min: number; perEmailHour: number; globalDay: number };

export type CreateIntentInput = {
  purpose: RequestablePurpose;
  /** Email ya normalizado y su clave de deduplicación (src/domain/contacts/email.ts). */
  email: string;
  emailKey: string;
  /** Pedido de novedades. El HTTP lo fuerza a false si MARKETING_ENABLED está apagado. */
  marketing: boolean;
  noticeVersion: string;
  idempotencyKey: string;
  /** IP del cliente según el proxy de confianza; null si no hay proxy configurado. Nunca se guarda en claro. */
  clientIp: string | null;
  /** Campaña ya saneada contra la lista cerrada (DEV-13). Solo se guarda con la analítica encendida. */
  attribution?: Attribution | null;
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
  links: LinkPolicy,
  /** Analítica (DEV-13): null = apagada. Un fallo al registrar nunca revierte el alta. */
  analytics: AnalyticsContext | null = null,
): Promise<CreateIntentResult> {
  const keyHash = fingerprint(secret, "idempotency", CREATE_OPERATION, input.idempotencyKey);
  const payload = fingerprint(secret, "payload", input.purpose, input.emailKey, String(input.marketing), input.noticeVersion);

  const buckets: RateBucket[] = [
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
      // 1. Idempotencia: doble clic o reintento tras timeout = mismo efecto, sin escribir nada más.
      const claim = await claimIdempotency(c, CREATE_OPERATION, keyHash, payload);
      if (claim === "conflict") return { kind: "idempotency_conflict" };
      if (claim === "replay") return { kind: "accepted", replay: true };

      // 2. Límites de frecuencia: contador atómico por ventana fija. Si se supera, se revierte todo.
      const retryAfter = await takeRateLimits(c, buckets);
      if (retryAfter !== null) throw new Abort({ kind: "rate_limited", retryAfter });

      // 3. Contacto: deduplicado por email_key. Nunca se cambia el email ni el nombre de uno existente.
      const contact = await c.query<{ id: string }>(
        `insert into academy.contacts (email, email_key) values ($1, $2)
         on conflict (email_key) do update set updated_at = academy.contacts.updated_at
         returning id`,
        [input.email, input.emailKey],
      );
      const contactId = contact.rows[0]!.id;

      // 4. Intención del propósito exacto, con su evidencia y su primer enlace.
      const created = await c.query<{ id: string }>(
        `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, $2, $3, 'web')
         on conflict (contact_id, purpose) do nothing
         returning id`,
        [contactId, input.purpose, input.noticeVersion],
      );
      if (created.rowCount === 1) {
        await c.query(
          `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
           values ($1, $2, 'requested', $3, 'web_form')`,
          [contactId, input.purpose, input.noticeVersion],
        );
        await issueVerification(c, { id: created.rows[0]!.id, purpose: input.purpose, status: "accepted_pending" }, links);
        // Evento de negocio en el punto exacto de la transición: solo una intención NUEVA cuenta como solicitud.
        await saveAttribution(c, analytics, created.rows[0]!.id, input.attribution ?? null);
        await recordInTransaction(c, analytics, {
          name: input.purpose === "waitlist_course" ? "waitlist_signup_requested" : "roadmap_request",
          page: input.purpose === "waitlist_course" ? "waitlist_form" : "roadmap",
          attribution: input.attribution ?? null,
        });
      } else {
        // Ya existía: respuesta neutral y la intención no cambia. Si sigue pendiente y pasó la espera mínima,
        // sale un enlace nuevo (como «Solicitar otro enlace»); si el curso ya está confirmado, nada.
        const existing = await c.query<IntentRef>(
          `select id, purpose, status from academy.intents where contact_id = $1 and purpose = $2 for update`,
          [contactId, input.purpose],
        );
        await requestNewLink(c, existing.rows[0]!, links);
      }

      // 5. Novedades (DEV-12): evidencia del pedido y su propia confirmación pendiente. No suscribe: la persona
      //    confirma aparte, con su enlace, y el correo sale cuando la dirección está probada. No reactiva una baja.
      //    Casilla sin marcar: no se registra nada ni se revoca un consentimiento previo.
      if (input.marketing) {
        const ev = await c.query<{ id: string }>(
          `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
           values ($1, 'marketing', 'requested', $2, 'web_form') returning id`,
          [contactId, input.noticeVersion],
        );
        await requestMarketing(c, contactId, input.noticeVersion, ev.rows[0]!.id, links);
      }

      // 6. Resultado reutilizable por los reintentos con la misma clave. Sin datos de la persona.
      await storeIdempotentResult(c, CREATE_OPERATION, keyHash, ACCEPTED_RESULT);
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
