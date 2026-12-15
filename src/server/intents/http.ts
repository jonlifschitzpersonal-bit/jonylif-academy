import { isIP } from "node:net";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { normalizeEmail } from "@/domain/contacts/email";
import {
  IDEMPOTENCY_HEADER,
  IDEMPOTENCY_KEY_RE,
  intentRequestSchema,
  MAX_BODY_BYTES,
  type IntentResponse,
} from "@/domain/intents/contract";
import { captureOpenFor } from "@/server/capture";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { createIntent, type CreateIntentInput, type CreateIntentResult, type IntentLimits } from "./create";

/**
 * POST /api/intents (DEV-09). Valida todo en el servidor aunque el formulario ya lo haga; responde de forma
 * neutral (202 tanto si el correo es nuevo como si ya estaba) y nunca simula éxito: si la base falla, 503.
 * Los registros técnicos llevan solo un evento y un código; nunca correo, IP, clave ni cuerpo.
 */
export type IntentDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  create?: (db: Db, secret: string, limits: IntentLimits, input: CreateIntentInput) => Promise<CreateIntentResult>;
  afterAccept?: (db: Db) => Promise<void>;
  roadmapPublished: boolean;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

function reply(status: number, body: IntentResponse, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

/** Lee el cuerpo sin aceptar más de `max` bytes ni UTF-8 inválido. null si se excede o no se puede leer. */
async function readBody(req: Request, max: number): Promise<string | null> {
  const declared = req.headers.get("content-length");
  if (declared !== null && !(Number(declared) <= max)) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return null;
  }
}

function clientIp(req: Request, header: string | undefined): string | null {
  if (!header) return null;
  const value = req.headers.get(header)?.trim() ?? "";
  return isIP(value) ? value : null;
}

export async function handleCreateIntent(req: Request, deps: IntentDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("intents.config_invalid");
    return reply(503, { error: "unavailable" });
  }
  if (!env.CAPTURE_ENABLED || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET) return reply(503, { error: "unavailable" });

  // Solo el propio sitio: sin CORS y con Origin obligatorio (CSRF/abuso desde otros orígenes).
  if (req.headers.get("origin") !== new URL(env.APP_ORIGIN).origin) return reply(403, { error: "forbidden" });

  const type = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (type !== "application/json") return reply(415, { error: "invalid_request" });

  const key = req.headers.get(IDEMPOTENCY_HEADER) ?? "";
  if (!IDEMPOTENCY_KEY_RE.test(key)) return reply(400, { error: "invalid_request" });

  const text = await readBody(req, MAX_BODY_BYTES);
  if (text === null) return reply(413, { error: "invalid_request" });

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return reply(400, { error: "invalid_request" });
  }
  const parsed = intentRequestSchema.safeParse(json);
  if (!parsed.success) return reply(400, { error: "invalid_request" });
  const body = parsed.data;

  if (!captureOpenFor(env, body.purpose, deps.roadmapPublished)) return reply(503, { error: "unavailable" });
  // La versión del aviso la decide el servidor; un valor distinto (página vieja o inventado) no se registra.
  if (body.notice_version !== CAPTURE_NOTICE_VERSION) return reply(422, { error: "notice_outdated" });

  const email = normalizeEmail(body.email);
  if (!email.ok) return reply(422, { error: "validation", fields: { email: email.reason } });

  const ipHeader = env.TRUSTED_IP_HEADER;
  const ip = clientIp(req, ipHeader);
  if (ipHeader && ip === null) deps.log("intents.client_ip_missing");

  const db = deps.db(env.DATABASE_URL);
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
        marketing: body.marketing,
        noticeVersion: body.notice_version,
        idempotencyKey: key,
        clientIp: ip,
      },
    );
  } catch (e) {
    const code = (e as { code?: unknown }).code;
    deps.log("intents.db_error", { code: typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : "unknown" });
    return reply(503, { error: "unavailable" });
  }

  switch (result.kind) {
    case "accepted":
      if (!result.replay && deps.afterAccept) await deps.afterAccept(db).catch(() => undefined);
      return reply(202, { status: "accepted_pending" });
    case "idempotency_conflict":
      return reply(409, { error: "idempotency_conflict" });
    case "rate_limited":
      deps.log("intents.rate_limited");
      return reply(429, { error: "rate_limited", retry_after: result.retryAfter }, { "retry-after": String(result.retryAfter) });
  }
}
