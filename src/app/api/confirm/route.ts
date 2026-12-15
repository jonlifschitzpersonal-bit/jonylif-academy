import { ROADMAP_DELIVERY } from "@/server/delivery/manifest";
import { appDb } from "@/server/db/pool";
import { parseServerEnv } from "@/server/env";
import { handleConfirm } from "@/server/verification/http";

/** Confirmación explícita del correo (DEV-10). Solo POST: un GET (escáner, prefetch) nunca confirma. */
export const runtime = "nodejs";

export function POST(request: Request): Promise<Response> {
  return handleConfirm(request, {
    env: () => parseServerEnv(process.env),
    db: appDb,
    roadmapDelivery: ROADMAP_DELIVERY,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
