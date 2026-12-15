import { pruneExpired } from "@/server/intents/create";
import { handleCreateIntent } from "@/server/intents/http";
import { ROADMAP_PUBLISHED } from "@/server/capture";
import { appDb } from "@/server/db/pool";
import { parseServerEnv } from "@/server/env";

/** Alta de solicitudes de lista de espera y roadmap (DEV-09). Solo POST; el resto de métodos responde 405. */
export const runtime = "nodejs";

export function POST(request: Request): Promise<Response> {
  return handleCreateIntent(request, {
    env: () => parseServerEnv(process.env),
    db: appDb,
    afterAccept: pruneExpired,
    roadmapPublished: ROADMAP_PUBLISHED,
    // Registro técnico mínimo: evento y código. Nunca datos de la solicitud.
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
