import { appDb } from "@/server/db/pool";
import { ROADMAP_DELIVERY } from "@/server/delivery/manifest";
import { handleDeliveryFile } from "@/server/delivery/http";
import { parseServerEnv } from "@/server/env";

/** Guía digital de R00 (DEV-11, ADR-0013): solo con sesión de descarga vigente y archivo verificado. Ver handleDeliveryFile. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<Response> {
  return handleDeliveryFile(request, "html", {
    env: () => parseServerEnv(process.env),
    db: appDb,
    delivery: ROADMAP_DELIVERY,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
