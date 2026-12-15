import type { Delivery } from "@/domain/catalog/delivery";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { normalizeEmail } from "@/domain/contacts/email";
import {
  IDEMPOTENCY_HEADER,
  IDEMPOTENCY_KEY_RE,
  intentRequestSchema,
  MAX_BODY_BYTES,
  resendRequestSchema,
  type IntentResponse,
} from "@/domain/intents/contract";
import { sanitizeAttribution } from "@/domain/analytics/campaigns";
import { analyticsContext, type AnalyticsContext } from "@/server/analytics/record";
import { captureOpenFor, marketingOpenFor } from "@/server/capture";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { clientIp, jsonReply, readJson, rejectForeign, sqlStateOf } from "@/server/http/common";
import type { LinkPolicy } from "@/server/verification/issue";
import { linkPolicy } from "@/server/verification/policy";
import { createIntent, type CreateIntentInput, type CreateIntentResult, type IntentLimits } from "./create";
import { resendLink, type ResendInput, type ResendLimits, type ResendResult } from "./resend";

/**
 * POST /api/intents (DEV-09) y POST /api/intents/resend (DEV-10). Validan todo en el servidor aunque el
 * formulario ya lo haga; responden de forma neutral (202 tanto si el correo es nuevo como si ya estaba o no
 * existe) y nunca simulan éxito: si la base falla, 503. Los registros técnicos llevan solo un evento y un
 * código; nunca correo, IP, clave ni cuerpo.
 */
export type IntentDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  create?: (
    db: Db,
    secret: string,
    limits: IntentLimits,
    input: CreateIntentInput,
    links: LinkPolicy,
    analytics: AnalyticsContext | null,
  ) => Promise<CreateIntentResult>;
  resend?: (db: Db, secret: string, limits: ResendLimits, input: ResendInput, links: LinkPolicy) => Promise<ResendResult>;
  afterAccept?: (db: Db) => Promise<void>;
  roadmapDelivery: Delivery | null;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

const reply = (status: number, body: IntentResponse, extra: Record<string, string> = {}) => jsonReply(status, body, extra);

type Prepared<T> =
  | { ok: false; response: Response }
  | { ok: true; env: ServerEnv & { DATABASE_URL: string; RATE_LIMIT_SECRET: string }; links: LinkPolicy; key: string; body: T };

/** Controles comunes: configuración, origen, tipo, clave de idempotencia, tamaño y esquema. */
async function prepare<T>(
  req: Request,
  deps: IntentDeps,
  event: string,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false } },
): Promise<Prepared<T>> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log(`${event}.config_invalid`);
    return { ok: false, response: reply(503, { error: "unavailable" }) };
  }
  if (!env.CAPTURE_ENABLED || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET || !env.OUTBOX_ENCRYPTION_KEY) {
    return { ok: false, response: reply(503, { error: "unavailable" }) };
  }
  const links = linkPolicy(env);
  const foreign = rejectForeign(req, env.APP_ORIGIN, (e) => ({ error: e }));
  if (foreign) return { ok: false, response: foreign };

  const key = req.headers.get(IDEMPOTENCY_HEADER) ?? "";
  if (!IDEMPOTENCY_KEY_RE.test(key)) return { ok: false, response: reply(400, { error: "invalid_request" }) };

  const json = await readJson(req, MAX_BODY_BYTES);
  if (!json.ok) return { ok: false, response: reply(json.status, { error: "invalid_request" }) };
  const parsed = schema.safeParse(json.value);
  if (!parsed.success) return { ok: false, response: reply(400, { error: "invalid_request" }) };
  return {
    ok: true,
    env: env as ServerEnv & { DATABASE_URL: string; RATE_LIMIT_SECRET: string },
    links,
    key,
    body: parsed.data,
  };
}

function ipFor(req: Request, env: ServerEnv, deps: IntentDeps, event: string): string | null {
  const ip = clientIp(req, env.TRUSTED_IP_HEADER);
  if (env.TRUSTED_IP_HEADER && ip === null) deps.log(`${event}.client_ip_missing`);
  return ip;
}

function limitedOrConflict(result: { kind: "idempotency_conflict" } | { kind: "rate_limited"; retryAfter: number }, deps: IntentDeps, event: string) {
  if (result.kind === "idempotency_conflict") return reply(409, { error: "idempotency_conflict" });
  deps.log(`${event}.rate_limited`);
  return reply(429, { error: "rate_limited", retry_after: result.retryAfter }, { "retry-after": String(result.retryAfter) });
}

export async function handleCreateIntent(req: Request, deps: IntentDeps): Promise<Response> {
  const p = await prepare(req, deps, "intents", intentRequestSchema);
  if (!p.ok) return p.response;
  const { env, body } = p;

  if (!captureOpenFor(env, body.purpose, deps.roadmapDelivery)) return reply(503, { error: "unavailable" });
  // La versión del aviso la decide el servidor; un valor distinto (página vieja o inventado) no se registra.
  if (body.notice_version !== CAPTURE_NOTICE_VERSION) return reply(422, { error: "notice_outdated" });

  const email = normalizeEmail(body.email);
  if (!email.ok) return reply(422, { error: "validation", fields: { email: email.reason } });

  const db = deps.db(env.DATABASE_URL);
  const analytics = analyticsContext(env, (code) => deps.log("analytics.record_failed", { code }));
  let result: CreateIntentResult;
  try {
    result = await (deps.create ?? createIntent)(
      db,
      env.RATE_LIMIT_SECRET,
      {
        perOrigin10min: env.INTENT_LIMIT_PER_ORIGIN_10MIN,
        perEmailHour: env.INTENT_LIMIT_PER_EMAIL_HOUR,
        globalDay: env.INTENT_LIMIT_GLOBAL_DAY,
      },
      {
        purpose: body.purpose,
        email: email.email,
        emailKey: email.key,
        // Con novedades apagadas la casilla no se muestra: si llega marcada igual, no se registra nada.
        marketing: body.marketing && marketingOpenFor(env),
        noticeVersion: body.notice_version,
        idempotencyKey: p.key,
        clientIp: ipFor(req, env, deps, "intents"),
        // Campaña (DEV-13): se vuelve a filtrar contra la lista cerrada; con la analítica apagada no se guarda.
        attribution: analytics ? sanitizeAttribution(body.campaign) : null,
      },
      p.links,
      analytics,
    );
  } catch (e) {
    deps.log("intents.db_error", { code: sqlStateOf(e) });
    return reply(503, { error: "unavailable" });
  }

  if (result.kind !== "accepted") return limitedOrConflict(result, deps, "intents");
  if (!result.replay && deps.afterAccept) await deps.afterAccept(db).catch(() => undefined);
  return reply(202, { status: "accepted_pending" });
}

export async function handleResend(req: Request, deps: IntentDeps): Promise<Response> {
  const p = await prepare(req, deps, "resend", resendRequestSchema);
  if (!p.ok) return p.response;
  const { env, body } = p;

  if (!captureOpenFor(env, body.purpose, deps.roadmapDelivery)) return reply(503, { error: "unavailable" });
  const email = normalizeEmail(body.email);
  if (!email.ok) return reply(422, { error: "validation", fields: { email: email.reason } });

  const db = deps.db(env.DATABASE_URL);
  let result: ResendResult;
  try {
    result = await (deps.resend ?? resendLink)(
      db,
      env.RATE_LIMIT_SECRET,
      {
        perOrigin10min: env.RESEND_LIMIT_PER_ORIGIN_10MIN,
        perEmailHour: env.RESEND_LIMIT_PER_EMAIL_HOUR,
        globalDay: env.RESEND_LIMIT_GLOBAL_DAY,
      },
      { purpose: body.purpose, emailKey: email.key, idempotencyKey: p.key, clientIp: ipFor(req, env, deps, "resend") },
      p.links,
    );
  } catch (e) {
    deps.log("resend.db_error", { code: sqlStateOf(e) });
    return reply(503, { error: "unavailable" });
  }

  if (result.kind !== "accepted") return limitedOrConflict(result, deps, "resend");
  if (!result.replay && deps.afterAccept) await deps.afterAccept(db).catch(() => undefined);
  return reply(202, { status: "accepted_pending" });
}
