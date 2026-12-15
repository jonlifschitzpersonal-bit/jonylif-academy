import { z } from "../../domain/zod.ts";
import { LINK_PURPOSES, type ConfirmResponse } from "@/domain/verification/link";
import type { Delivery } from "@/domain/catalog/delivery";
import { analyticsContext, type AnalyticsContext } from "@/server/analytics/record";
import { linkOpenFor, marketingOpenFor } from "@/server/capture";
import type { SessionPolicy } from "@/server/delivery/access";
import { sessionCookie } from "@/server/delivery/cookie";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { clientIp, jsonReply, readJson, rejectForeign, sqlStateOf } from "@/server/http/common";
import { confirmToken, type ConfirmInput, type ConfirmResult } from "./confirm";
import type { LinkPolicy } from "./issue";
import { linkPolicy } from "./policy";
import { TOKEN_RE } from "./tokens";

/**
 * POST /api/confirm (DEV-10). Acción explícita de la persona desde /confirmar; nunca un GET.
 * Origen propio obligatorio (CSRF), JSON estricto y pequeño. El token no se registra ni se devuelve.
 * Cualquier credencial no válida (inexistente, usada, vencida, revocada o de otro propósito) da el mismo 410.
 * Roadmap (DEV-11): si la confirmación abrió una sesión de descarga, la credencial va SOLO en una cookie HttpOnly
 * de esta respuesta (nunca en el cuerpo, la URL ni el registro).
 */
export type ConfirmDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  confirm?: (
    db: Db,
    secret: string,
    limitPerOrigin10min: number,
    input: ConfirmInput,
    delivery: SessionPolicy | null,
    marketing: LinkPolicy | null,
    analytics: AnalyticsContext | null,
  ) => Promise<ConfirmResult>;
  roadmapDelivery: Delivery | null;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

const MAX_CONFIRM_BYTES = 512;

const confirmSchema = z.strictObject({
  token: z.string().max(128),
  purpose: z.enum([LINK_PURPOSES.curso, LINK_PURPOSES.roadmap, LINK_PURPOSES.novedades]),
});

const reply = (status: number, body: ConfirmResponse, extra: Record<string, string> = {}) => jsonReply(status, body, extra);

export async function handleConfirm(req: Request, deps: ConfirmDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("confirm.config_invalid");
    return reply(503, { error: "unavailable" });
  }
  if (!env.CAPTURE_ENABLED || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET) return reply(503, { error: "unavailable" });

  const foreign = rejectForeign(req, env.APP_ORIGIN, (e) => ({ error: e }));
  if (foreign) return foreign;
  const json = await readJson(req, MAX_CONFIRM_BYTES);
  if (!json.ok) return reply(json.status, { error: "invalid_request" });
  const parsed = confirmSchema.safeParse(json.value);
  if (!parsed.success) return reply(400, { error: "invalid_request" });
  const body = parsed.data;
  if (!linkOpenFor(env, body.purpose, deps.roadmapDelivery)) return reply(503, { error: "unavailable" });
  // Un token con forma inválida es tan «no válido» como uno inexistente: misma respuesta, sin tocar la base.
  if (!TOKEN_RE.test(body.token)) return reply(410, { error: "link_invalid" });

  const ip = clientIp(req, env.TRUSTED_IP_HEADER);
  if (env.TRUSTED_IP_HEADER && ip === null) deps.log("confirm.client_ip_missing");

  let result: ConfirmResult;
  try {
    result = await (deps.confirm ?? confirmToken)(deps.db(env.DATABASE_URL), env.RATE_LIMIT_SECRET, env.CONFIRM_LIMIT_PER_ORIGIN_10MIN, {
      token: body.token,
      purpose: body.purpose,
      clientIp: ip,
    }, deps.roadmapDelivery ? { delivery: deps.roadmapDelivery, ttlMinutes: env.ACCESS_SESSION_TTL_MINUTES } : null,
    marketingOpenFor(env) ? linkPolicy(env) : null,
    analyticsContext(env, (code) => deps.log("analytics.record_failed", { code })));
  } catch (e) {
    deps.log("confirm.db_error", { code: sqlStateOf(e) });
    return reply(503, { error: "unavailable" });
  }
  switch (result.kind) {
    case "confirmed":
      if (result.purpose !== "roadmap_delivery") return reply(200, { status: "confirmed", purpose: result.purpose });
      if (!result.session) {
        deps.log("confirm.delivery_not_available");
        return reply(200, { status: "confirmed", purpose: result.purpose, delivery: "not_available" });
      }
      return reply(
        200,
        { status: "confirmed", purpose: result.purpose, delivery: "authorized" },
        { "set-cookie": sessionCookie(env.APP_ORIGIN, result.session.token, env.ACCESS_SESSION_TTL_MINUTES * 60) },
      );
    case "invalid":
      deps.log("confirm.invalid");
      return reply(410, { error: "link_invalid" });
    case "rate_limited":
      deps.log("confirm.rate_limited");
      return reply(429, { error: "rate_limited", retry_after: result.retryAfter }, { "retry-after": String(result.retryAfter) });
  }
}
