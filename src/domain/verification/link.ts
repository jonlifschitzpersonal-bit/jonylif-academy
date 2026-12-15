/**
 * Enlace de confirmación y contrato de POST /api/confirm (DEV-10, ADR-0012). Compartido por servidor, página
 * y procesador del outbox: solo tipos y funciones puras, con imports relativos (lo usan scripts de Node).
 *
 * Formato: `/confirmar?p=<curso|roadmap>#<token>`. El token va en el fragmento, que el navegador no envía al
 * servidor: no queda en logs del proxy ni del servidor, ni en Referer, y una visita GET (escáner, prefetch)
 * no puede consumir nada. El propósito en la query no es secreto; el servidor lo contrasta con el token.
 */
export const LINK_PURPOSES = { curso: "waitlist_course", roadmap: "roadmap_delivery" } as const;
export type LinkSlug = keyof typeof LINK_PURPOSES;
export type LinkPurpose = (typeof LINK_PURPOSES)[LinkSlug];

export const CONFIRM_PATH = "/confirmar";

export function slugFor(purpose: LinkPurpose): LinkSlug {
  return purpose === "waitlist_course" ? "curso" : "roadmap";
}

export function purposeFromSlug(slug: string | null | undefined): LinkPurpose | null {
  return slug === "curso" || slug === "roadmap" ? LINK_PURPOSES[slug] : null;
}

export function confirmLink(origin: string, purpose: LinkPurpose, token: string): string {
  return `${new URL(origin).origin}${CONFIRM_PATH}?p=${slugFor(purpose)}#${token}`;
}

/** POST /api/confirm: credencial + propósito que la persona ve en pantalla. Nada más. */
export type ConfirmRequest = { token: string; purpose: LinkPurpose };

/**
 * Respuestas públicas. `link_invalid` agrupa inexistente, usado, vencido, revocado y propósito cruzado:
 * no se distingue para no dar pistas sobre credenciales ajenas.
 */
/**
 * `delivery` (solo roadmap, DEV-11): «authorized» si la confirmación abrió una sesión de descarga (cookie
 * HttpOnly en la misma respuesta); «not_available» si el acceso está revocado.
 */
export type ConfirmResponse =
  | { status: "confirmed"; purpose: LinkPurpose; delivery?: "authorized" | "not_available" }
  | { error: "link_invalid" }
  | { error: "invalid_request" }
  | { error: "forbidden" }
  | { error: "rate_limited"; retry_after: number }
  | { error: "unavailable" };
