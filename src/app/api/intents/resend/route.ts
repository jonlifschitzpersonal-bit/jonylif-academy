import { pruneExpired } from "@/server/intents/create";
import { handleResend } from "@/server/intents/http";
import { ROADMAP_PUBLISHED } from "@/server/capture";
import { appDb } from "@/server/db/pool";
import { parseServerEnv } from "@/server/env";

/** Recuperación «Solicitar otro enlace» (DEV-10). Solo POST; respuesta neutral. */
export const runtime = "nodejs";

export function POST(request: Request): Promise<Response> {
  return handleResend(request, {
    env: () => parseServerEnv(process.env),
    db: appDb,
    afterAccept: pruneExpired,
    roadmapPublished: ROADMAP_PUBLISHED,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
