import { appDb } from "@/server/db/pool";
import { parseServerEnv } from "@/server/env";
import { handlePreferences } from "@/server/marketing/http";

/** Baja de novedades (DEV-12). Solo POST: abrir el enlace (GET de la página) nunca da de baja. */
export const runtime = "nodejs";

export function POST(request: Request): Promise<Response> {
  return handlePreferences(request, {
    env: () => parseServerEnv(process.env),
    db: appDb,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
