import { z } from "../zod.ts";
import { RESOURCE_ID_RE, VERSION_RE } from "@/domain/catalog/schema";
import { CAMPAIGN_VALUE_RE } from "./campaigns";

/**
 * Diccionario de eventos (DEV-13A, ADR-0015; S05_P04 §5). Única lista permitida: el servidor rechaza cualquier
 * nombre, página o propiedad que no esté acá. Versionado: un cambio de significado sube SCHEMA_VERSION y se
 * documenta en docs/analytics/eventos.md. Nada de datos de la persona: ni correo, IP, URL completa, cookies,
 * tokens, texto escrito por la persona ni identificadores de contacto o de intención.
 *
 * Tres estados:
 * - active: se registra cuando ANALYTICS_ENABLED está encendido (y su gate lo permite).
 * - na: no se puede medir con honestidad hoy; el reporte lo informa como NA (D-S05-09).
 * - future: requiere una funcionalidad y una finalidad aprobadas que todavía no existen.
 */
export { ANALYTICS_SCHEMA_VERSION } from "./version.ts";
import { ANALYTICS_SCHEMA_VERSION } from "./version.ts";

/** Páginas canónicas: identificador de ruta, nunca el pathname (que podría llevar datos). */
export const PAGE_KEYS = [
  "home",
  "course",
  "waitlist_form",
  "resource_list",
  "resource_detail",
  "roadmap",
  "roadmap_delivery",
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

export type EventSpec = {
  status: "active" | "na" | "future";
  /** Quién lo emite. El navegador nunca declara altas, confirmaciones, entregas ni consentimientos. */
  emitter: "client" | "server";
  /** Disparador exacto, tal como figura en el diccionario. */
  trigger: string;
  /** Página donde ocurre (si aplica). Un evento de cliente solo se acepta con esta página. */
  page?: PageKey;
  /** El evento identifica un recurso y su versión publicada. */
  resource?: boolean;
  /** Propósito de la intención (eventos de negocio). */
  purpose?: "waitlist_course" | "roadmap_delivery" | "marketing";
};

export const EVENTS = {
  home_view: { status: "active", emitter: "client", page: "home", trigger: "Inicio montado tras una navegación efectiva (no prefetch ni render del servidor)." },
  course_view: { status: "active", emitter: "client", page: "course", trigger: "Página del curso montada tras una navegación efectiva." },
  resource_list_view: { status: "active", emitter: "client", page: "resource_list", trigger: "Biblioteca pública montada tras una navegación efectiva." },
  resource_view: { status: "active", emitter: "client", page: "resource_detail", resource: true, trigger: "Ficha de un recurso publicado montada; lleva recurso y versión." },
  resource_download_click: { status: "active", emitter: "client", page: "resource_detail", resource: true, trigger: "Clic en «Descargar» de un kit aprobado. Es un clic, no una transferencia." },
  waitlist_form_view: { status: "active", emitter: "client", page: "waitlist_form", trigger: "Formulario de lista de espera visible (captación abierta), una vez por vista montada." },
  waitlist_signup_requested: { status: "active", emitter: "server", purpose: "waitlist_course", trigger: "Intención de curso NUEVA persistida. Doble clic, reintento o repetición no es nueva." },
  waitlist_signup_confirmed: { status: "active", emitter: "server", purpose: "waitlist_course", trigger: "Transición pendiente → confirmada de la intención de curso, en la misma transacción." },
  roadmap_view: { status: "active", emitter: "client", page: "roadmap", resource: true, trigger: "Landing de R00 montada tras una navegación efectiva." },
  roadmap_request: { status: "active", emitter: "server", purpose: "roadmap_delivery", trigger: "Intención de roadmap NUEVA persistida. Un reenvío o una recuperación no es un lead nuevo." },
  roadmap_email_confirmed: { status: "active", emitter: "server", purpose: "roadmap_delivery", trigger: "Transición pendiente → confirmada de la intención de roadmap. No activa curso ni novedades." },
  roadmap_delivery_success: { status: "na", emitter: "server", purpose: "roadmap_delivery", trigger: "Entrega del correo al buzón según el proveedor. Sin webhook verificado: NA. «Aceptado por el proveedor» es un hecho operativo del outbox, no esto." },
  roadmap_download_click: { status: "active", emitter: "client", page: "roadmap_delivery", resource: true, trigger: "Clic en «Descargar PDF» con sesión de descarga vigente. Es un clic, no una transferencia." },
  roadmap_download_success: { status: "na", emitter: "server", resource: true, trigger: "Archivo recibido completo. El servidor no observa el final de la transferencia: NA." },
  roadmap_guide_open: { status: "active", emitter: "server", resource: true, trigger: "El servidor entregó la guía HTML verificada a una sesión vigente. Abrir no es leer." },
  marketing_opt_in: { status: "active", emitter: "server", purpose: "marketing", trigger: "Confirmación de novedades por su propio enlace (pending → opted_in). Nunca por casilla, R00 ni lista." },
  roadmap_feedback_submit: { status: "future", emitter: "server", trigger: "Feedback voluntario aceptado. Requiere funcionalidad y finalidad aprobadas; nunca texto en analítica." },
} as const satisfies Record<string, EventSpec>;

export type EventName = keyof typeof EVENTS;
type ActiveName<E extends "client" | "server"> = {
  [K in EventName]: (typeof EVENTS)[K]["status"] extends "active" ? ((typeof EVENTS)[K]["emitter"] extends E ? K : never) : never;
}[EventName];
export type ClientEventName = ActiveName<"client">;
export type ServerEventName = ActiveName<"server">;

const names = Object.keys(EVENTS) as EventName[];
export const ACTIVE_EVENTS = names.filter((n) => EVENTS[n].status === "active");
export const CLIENT_EVENTS = ACTIVE_EVENTS.filter((n) => EVENTS[n].emitter === "client") as ClientEventName[];
export const SERVER_EVENTS = ACTIVE_EVENTS.filter((n) => EVENTS[n].emitter === "server") as ServerEventName[];

const campaignValue = z.string().regex(CAMPAIGN_VALUE_RE);

/** Cuerpo de POST /api/events. Estricto: una propiedad no documentada invalida el evento entero. */
export const clientEventSchema = z.strictObject({
  v: z.literal(ANALYTICS_SCHEMA_VERSION),
  name: z.enum(CLIENT_EVENTS as [ClientEventName, ...ClientEventName[]]),
  page: z.enum(PAGE_KEYS),
  // Mismo formato que el catálogo público; además, el servidor exige que el recurso esté publicado.
  resource: z.strictObject({ id: z.string().regex(RESOURCE_ID_RE), version: z.string().regex(VERSION_RE) }).optional(),
  campaign: z
    .strictObject({
      source: campaignValue,
      medium: campaignValue,
      campaign: campaignValue,
      content: campaignValue.optional(),
      term: campaignValue.optional(),
    })
    .optional(),
});
export type ClientEvent = z.infer<typeof clientEventSchema>;

/** Tope del cuerpo de un evento de cliente: el legítimo ocupa unos 250 bytes. */
export const MAX_EVENT_BYTES = 1024;

/** ¿La página y el recurso corresponden al evento? (además de la validación de forma). */
export function eventShapeOk(e: Pick<ClientEvent, "name" | "page" | "resource">): boolean {
  const spec: EventSpec = EVENTS[e.name];
  if (spec.page !== e.page) return false;
  return Boolean(spec.resource) === (e.resource !== undefined);
}
