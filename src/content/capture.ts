import type { RequestablePurpose } from "@/domain/intents/contract";

/**
 * Textos y versión del aviso de captación (DEV-09). La versión la fija el servidor: el formulario la envía y
 * el servidor la compara; si no coincide, se pide recargar. Cambiar cualquier texto de consentimiento
 * exige subir la versión. Borrador hasta el gate Legal (aviso de privacidad aprobado).
 */
export const CAPTURE_NOTICE_VERSION = "borrador-2026-12-15";

export const MARKETING_OPT_IN_LABEL =
  "También quiero recibir consejos, recursos y novedades de la academia (opcional).";
export const MARKETING_OPT_IN_HELP = "Si la marcas, te pediremos que lo confirmes por separado.";

type FlowCopy = {
  formTitle: string;
  submit: string;
  notice: string;
  steps: readonly [string, string, string];
};

export const FLOW_COPY: Record<RequestablePurpose, FlowCopy> = {
  waitlist_course: {
    formTitle: "Unirme a la lista de espera",
    submit: "Unirme a la lista de espera",
    notice: "Recibe un aviso cuando abra la inscripción. No es una compra ni una reserva de plaza.",
    steps: ["Solicitud", "Verificación", "Confirmación"],
  },
  roadmap_delivery: {
    formTitle: "Obtener la guía gratuita",
    submit: "Obtener la guía gratuita",
    notice: "Recibe el PDF y la versión digital de la guía. Es independiente de la lista de espera del curso.",
    steps: ["Solicitud", "Verificación", "Entrega"],
  },
};

/** Mensajes de estado del formulario (S05_P03 §5). Nunca anuncian un envío o una confirmación que no ocurrió. */
export const STATUS_TEXT = {
  pendingTitle: "Revisa tu correo.",
  pendingBody: "Recibimos tu solicitud. Revisa tu correo para confirmar tu dirección.",
  pendingMarketing: "Las novedades son aparte: no te suscribimos a nada sin tu confirmación.",
  serviceError: "No pudimos procesar la solicitud. Inténtalo de nuevo.",
  offline: "No hay conexión. Revisa tu conexión a internet e inténtalo de nuevo.",
  rateLimited: "Recibimos demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.",
  unavailable: "El registro no está disponible en este momento. Inténtalo más tarde.",
  noticeOutdated: "El aviso de esta página cambió. Recarga la página para ver la versión vigente.",
  validationSummary: "Revisa el campo marcado.",
} as const;
