import { z } from "../../domain/zod.ts";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import type { PreferencesResponse } from "@/domain/verification/link";
import { preferencesOpenFor } from "@/server/capture";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { clientIp, jsonReply, readJson, rejectForeign, sqlStateOf } from "@/server/http/common";
import { TOKEN_RE } from "@/server/verification/tokens";
import { unsubscribe, type UnsubscribeInput, type UnsubscribeResult } from "./unsubscribe";

/**
 * POST /api/preferences (DEV-12). Acción explícita desde /novedades/baja; nunca un GET.
 * Origen propio (CSRF), JSON estricto y pequeño. La credencial no se registra ni se devuelve.
 * Credencial inexistente o vencida: 410. Válida: 200 «unsubscribed», siempre igual, haya estado o no suscrita.
 * No depende de CAPTURE_ENABLED ni de MARKETING_ENABLED: solo de la base (ver preferencesOpenFor).
 */
export type PreferencesDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  unsubscribe?: (db: Db, secret: string, limitPerOrigin10min: number, input: UnsubscribeInput) => Promise<UnsubscribeResult>;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

const MAX_BYTES = 512;

const schema = z.strictObject({
  token: z.string().max(128),
  action: z.literal("unsubscribe"),
});

const reply = (status: number, body: PreferencesResponse, extra: Record<string, string> = {}) => jsonReply(status, body, extra);

export async function handlePreferences(req: Request, deps: PreferencesDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("preferences.config_invalid");
    return reply(503, { error: "unavailable" });
  }
  if (!preferencesOpenFor(env)) return reply(503, { error: "unavailable" });

  const foreign = rejectForeign(req, env.APP_ORIGIN, (e) => ({ error: e }));
  if (foreign) return foreign;
  const json = await readJson(req, MAX_BYTES);
  if (!json.ok) return reply(json.status, { error: "invalid_request" });
  const parsed = schema.safeParse(json.value);
  if (!parsed.success) return reply(400, { error: "invalid_request" });
  if (!TOKEN_RE.test(parsed.data.token)) return reply(410, { error: "link_invalid" });

  const ip = clientIp(req, env.TRUSTED_IP_HEADER);
  if (env.TRUSTED_IP_HEADER && ip === null) deps.log("preferences.client_ip_missing");

  let result: UnsubscribeResult;
  try {
    result = await (deps.unsubscribe ?? unsubscribe)(deps.db(env.DATABASE_URL), env.RATE_LIMIT_SECRET, env.PREFERENCES_LIMIT_PER_ORIGIN_10MIN, {
      token: parsed.data.token,
      noticeVersion: CAPTURE_NOTICE_VERSION,
      clientIp: ip,
    });
  } catch (e) {
    deps.log("preferences.db_error", { code: sqlStateOf(e) });
    return reply(503, { error: "unavailable" });
  }
  switch (result.kind) {
    case "unsubscribed":
      return reply(200, { status: "unsubscribed" });
    case "invalid":
      deps.log("preferences.invalid");
      return reply(410, { error: "link_invalid" });
    case "rate_limited":
      deps.log("preferences.rate_limited");
      return reply(429, { error: "rate_limited", retry_after: result.retryAfter }, { "retry-after": String(result.retryAfter) });
  }
}
