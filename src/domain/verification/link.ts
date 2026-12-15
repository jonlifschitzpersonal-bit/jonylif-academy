/**
 * Enlace de confirmación y contrato de POST /api/confirm (DEV-10, ADR-0012). Compartido por servidor, página
 * y procesador del outbox: solo tipos y funciones puras, con imports relativos (lo usan scripts de Node).
 *
 * Formato: `/confirmar?p=<curso|roadmap|novedades>#<token>`. El token va en el fragmento, que el navegador no envía al
 * servidor: no queda en logs del proxy ni del servidor, ni en Referer, y una visita GET (escáner, prefetch)
 * no puede consumir nada. El propósito en la query no es secreto; el servidor lo contrasta con el token.
 */
export const LINK_PURPOSES = { curso: "waitlist_course", roadmap: "roadmap_delivery", novedades: "marketing" } as const;
export type LinkSlug = keyof typeof LINK_PURPOSES;
export type LinkPurpose = (typeof LINK_PURPOSES)[LinkSlug];

export const CONFIRM_PATH = "/confirmar";

const SLUGS: Record<LinkPurpose, LinkSlug> = { waitlist_course: "curso", roadmap_delivery: "roadmap", marketing: "novedades" };

export function slugFor(purpose: LinkPurpose): LinkSlug {
  return SLUGS[purpose];
}

export function purposeFromSlug(slug: string | null | undefined): LinkPurpose | null {
  return slug === "curso" || slug === "roadmap" || slug === "novedades" ? LINK_PURPOSES[slug] : null;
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

/**
 * Baja de novedades (DEV-12, ADR-0014): `/novedades/baja#<credencial>`. Igual que la confirmación, la credencial
 * va en el fragmento (no llega a logs ni a Referer) y abrir la página no cambia nada: la baja la hace el botón
 * con POST /api/preferences. La credencial es reutilizable: darse de baja dos veces da el mismo resultado.
 */
export const UNSUBSCRIBE_PATH = "/novedades/baja";

export function unsubscribeLink(origin: string, token: string): string {
  return `${new URL(origin).origin}${UNSUBSCRIBE_PATH}#${token}`;
}

/** POST /api/preferences: credencial y acción. Por ahora la única acción es la baja de novedades. */
export type PreferencesRequest = { token: string; action: "unsubscribe" };

/**
 * `unsubscribed` es la misma respuesta haya estado o no suscrita la persona (no revela nada). `link_invalid`:
 * credencial inexistente o vencida.
 */
export type PreferencesResponse =
  | { status: "unsubscribed" }
  | { error: "link_invalid" }
  | { error: "invalid_request" }
  | { error: "forbidden" }
  | { error: "rate_limited"; retry_after: number }
  | { error: "unavailable" };
