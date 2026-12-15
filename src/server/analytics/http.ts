import type { Delivery } from "@/domain/catalog/delivery";
import type { PublicCatalog } from "@/domain/catalog/schema";
import { sanitizeAttribution } from "@/domain/analytics/campaigns";
import { clientEventSchema, eventShapeOk, MAX_EVENT_BYTES, type ClientEvent } from "@/domain/analytics/events";
import { withTransaction, type Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { clientIp, jsonReply, readJson, rejectForeign, sqlStateOf } from "@/server/http/common";
import { takeRateLimits, type RateBucket } from "@/server/intents/guards";
import { fingerprint } from "@/server/intents/keys";
import { analyticsContext, recordInTransaction } from "./record";

/**
 * POST /api/events (DEV-13B, ADR-0015). Solo eventos de navegación y clics de la lista permitida.
 * - Apagado (ANALYTICS_ENABLED o gate de privacidad): 503 sin tocar la base.
 * - Solo el propio sitio (Origin) y JSON; cuerpo chico y estricto: un campo no documentado invalida el evento.
 * - La página y el recurso tienen que corresponder al evento, y el recurso tiene que estar publicado (o, para el
 *   PDF de R00, ser la entrega aprobada vigente). Nada de pathname, referrer, texto ni identificadores.
 * - Campaña: se vuelve a filtrar contra la lista cerrada; lo desconocido queda sin campaña.
 * - El servidor fija la hora y el entorno: el navegador no puede marcar un evento como de producción.
 * - Topes por origen (proxy de confianza) y global diario, para no agotar la cuota de la base.
 * - Responde 204 sin cuerpo. El navegador ignora cualquier error: una métrica perdida nunca se muestra.
 */
export type EventDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  catalog: PublicCatalog;
  roadmapDelivery: Delivery | null;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

export const EVENTS_OPERATION = "analytics.client_event";

const NO_CONTENT = () => new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
const err = (status: number, error: string, extra: Record<string, string> = {}) => jsonReply(status, { error }, extra);

/** ¿El recurso del evento existe en esa versión y admite esa acción? */
export function resourceAllowed(e: ClientEvent, catalog: PublicCatalog, delivery: Delivery | null): boolean {
  if (!e.resource) return true;
  const { id, version } = e.resource;
  if (e.name === "roadmap_download_click") return delivery !== null && delivery.id === id && delivery.version === version;
  const r = catalog.resources.find((x) => x.id === id && x.version === version);
  if (!r) return false;
  if (e.name === "resource_download_click") return r.downloads.length > 0;
  if (e.name === "roadmap_view") return r.id === "R00";
  return r.id !== "R00";
}

export async function handleClientEvent(req: Request, deps: EventDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("events.config_invalid");
    return err(503, "unavailable");
  }
  const ctx = analyticsContext(env, (code) => deps.log("analytics.record_failed", { code }));
  if (!ctx || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET) return err(503, "unavailable");

  const foreign = rejectForeign(req, env.APP_ORIGIN, (e) => ({ error: e }));
  if (foreign) return foreign;
  const json = await readJson(req, MAX_EVENT_BYTES);
  if (!json.ok) return err(json.status, "invalid_request");
  const parsed = clientEventSchema.safeParse(json.value);
  if (!parsed.success) return err(400, "invalid_request");
  const e = parsed.data;
  if (!eventShapeOk(e) || !resourceAllowed(e, deps.catalog, deps.roadmapDelivery)) return err(400, "invalid_request");

  const secret = env.RATE_LIMIT_SECRET;
  const buckets: RateBucket[] = [
    { bucket: fingerprint(secret, "rate", EVENTS_OPERATION, "global"), seconds: 86_400, max: env.ANALYTICS_LIMIT_GLOBAL_DAY },
  ];
  const ip = clientIp(req, env.TRUSTED_IP_HEADER);
  if (ip) {
    buckets.push({
      bucket: fingerprint(secret, "rate", EVENTS_OPERATION, "origin", ip),
      seconds: 600,
      max: env.ANALYTICS_LIMIT_PER_ORIGIN_10MIN,
    });
  }

  try {
    const retryAfter = await withTransaction(deps.db(env.DATABASE_URL), async (c) => {
      const wait = await takeRateLimits(c, buckets);
      if (wait !== null) return wait;
      await recordInTransaction(c, ctx, {
        name: e.name,
        page: e.page,
        resource: e.resource,
        attribution: sanitizeAttribution(e.campaign),
      });
      return null;
    });
    if (retryAfter !== null) {
      deps.log("events.rate_limited");
      return err(429, "rate_limited", { "retry-after": String(retryAfter) });
    }
  } catch (x) {
    deps.log("events.db_error", { code: sqlStateOf(x) });
    return err(503, "unavailable");
  }
  return NO_CONTENT();
}
