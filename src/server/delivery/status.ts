import { cookies } from "next/headers";
import type { Delivery } from "@/domain/catalog/delivery";
import { deliveryOpenFor } from "@/server/capture";
import { appDb } from "@/server/db/pool";
import { parseServerEnv, type ServerEnv } from "@/server/env";
import { sqlStateOf } from "@/server/http/common";
import { checkDeliverySession, type AccessState } from "./access";
import { sessionCookieName, validSessionToken } from "./cookie";
import { ROADMAP_DELIVERY } from "./manifest";

/**
 * Estado de la entrega para /recursos/roadmap/gracias (vista resultado-roadmap). Sale de la base en cada pedido:
 * la página nunca supone un acceso. `closed` = gate cerrado (404 real).
 */
export type DeliveryStatus =
  | { kind: "closed" }
  | { kind: Exclude<AccessState, "authorized"> | "service_error"; ttlMinutes: number }
  | { kind: "authorized"; ttlMinutes: number; delivery: Delivery };

export async function currentDeliveryStatus(): Promise<DeliveryStatus> {
  let env: ServerEnv;
  try {
    env = parseServerEnv(process.env);
  } catch {
    console.warn(JSON.stringify({ event: "delivery.config_invalid" }));
    return { kind: "closed" };
  }
  const delivery = ROADMAP_DELIVERY;
  if (!deliveryOpenFor(env, delivery)) return { kind: "closed" };
  const ttlMinutes = env.ACCESS_SESSION_TTL_MINUTES;
  const token = validSessionToken((await cookies()).get(sessionCookieName(env.APP_ORIGIN))?.value);
  try {
    const state = await checkDeliverySession(appDb(env.DATABASE_URL!), token, delivery);
    return state === "authorized" ? { kind: "authorized", ttlMinutes, delivery } : { kind: state, ttlMinutes };
  } catch (e) {
    console.warn(JSON.stringify({ event: "delivery.db_error", code: sqlStateOf(e) }));
    return { kind: "service_error", ttlMinutes };
  }
}
