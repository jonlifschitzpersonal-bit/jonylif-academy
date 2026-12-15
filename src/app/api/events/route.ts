import { publicCatalog } from "@/content/public-catalog";
import { handleClientEvent } from "@/server/analytics/http";
import { appDb } from "@/server/db/pool";
import { ROADMAP_DELIVERY } from "@/server/delivery/manifest";
import { parseServerEnv } from "@/server/env";

/** Eventos de navegación y clics (DEV-13, ADR-0015). Apagado por defecto: 503. Ver handleClientEvent. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function POST(request: Request): Promise<Response> {
  return handleClientEvent(request, {
    env: () => parseServerEnv(process.env),
    db: appDb,
    catalog: publicCatalog,
    roadmapDelivery: ROADMAP_DELIVERY,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
