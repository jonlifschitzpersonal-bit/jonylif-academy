import { attributionFromSearch } from "@/domain/analytics/campaigns";
import type { ClientEvent } from "@/domain/analytics/events";
import { ANALYTICS_SCHEMA_VERSION } from "@/domain/analytics/version";

/**
 * Envío de eventos del navegador (DEV-13B, ADR-0015).
 * - Se decide al construir (next.config.ts → NEXT_PUBLIC_ANALYTICS): con la analítica apagada este código no
 *   envía nada y el minificador lo descarta.
 * - Sin cookies, sin almacenamiento y sin identificador de sesión (decisión 1 de DEV-13).
 * - Solo las vistas llevan campaña, y solo si la URL trae una campaña registrada (lista cerrada).
 * - Fuego y olvido: un error nunca llega a la persona ni reintenta.
 */
export const ANALYTICS_CLIENT = process.env.NEXT_PUBLIC_ANALYTICS === "1";

export type TrackedEvent = Pick<ClientEvent, "name" | "page" | "resource">;

/** Cuerpo exacto que se envía. Separado para probarlo sin navegador. */
export function eventBody(e: TrackedEvent, search: string): ClientEvent {
  const body: ClientEvent = { v: ANALYTICS_SCHEMA_VERSION, name: e.name, page: e.page };
  if (e.resource) body.resource = { id: e.resource.id, version: e.resource.version };
  if (e.name.endsWith("_view")) {
    const campaign = attributionFromSearch(search);
    if (campaign) body.campaign = campaign;
  }
  return body;
}

export function sendEvent(e: TrackedEvent): void {
  if (!ANALYTICS_CLIENT || typeof window === "undefined") return;
  try {
    void fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(eventBody(e, window.location.search)),
      keepalive: true,
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    }).catch(() => undefined);
  } catch {
    // Nunca afecta la navegación.
  }
}

/** Campaña de la URL actual para adjuntar a una solicitud (solo con analítica encendida). */
export function currentCampaign(): ClientEvent["campaign"] {
  if (!ANALYTICS_CLIENT || typeof window === "undefined") return undefined;
  return attributionFromSearch(window.location.search) ?? undefined;
}
