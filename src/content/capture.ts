import type { RequestablePurpose } from "@/domain/intents/contract";
import type { LinkPurpose } from "@/domain/verification/link";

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
  pendingBody: "Recibimos tu solicitud. Revisa tu correo; si no llega, puedes solicitar otro enlace.",
  pendingMarketing:
    "Las novedades son aparte: te pediremos que las confirmes en otro correo, una vez verificada tu dirección. Sin esa confirmación no te suscribimos a nada.",
  serviceError: "No pudimos procesar la solicitud. Inténtalo de nuevo.",
  offline: "No hay conexión. Revisa tu conexión a internet e inténtalo de nuevo.",
  rateLimited: "Recibimos demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.",
  unavailable: "El registro no está disponible en este momento. Inténtalo más tarde.",
  noticeOutdated: "El aviso de esta página cambió. Recarga la página para ver la versión vigente.",
  validationSummary: "Revisa el campo marcado.",
} as const;

/** Recuperación «Solicita un nuevo enlace» (DEV-10, vistas recuperar-curso / recuperar-roadmap; S04 P04 §7). */
export const RECOVERY_TEXT = {
  eyebrow: "Recuperación",
  titleLead: "Solicita un",
  titleAccent: "nuevo enlace.",
  intro: "Si el enlace venció o no encuentras el correo, puedes solicitar otro sin suscribirte nuevamente.",
  neutral: "La respuesta no revelará si la dirección está registrada.",
  submit: "Solicitar otro enlace",
  sentTitle: "Revisa tu correo.",
  sentBody: "Si existe una solicitud con esa dirección, recibirás un enlace nuevo en unos minutos.",
  sentHint: "Si acabas de pedir uno, espera un minuto antes de volver a intentarlo.",
  otherAddress: "Usar otra dirección",
  entryQuestion: "¿Ya te registraste y no encuentras el correo?",
  entryLink: "Solicita un nuevo enlace",
  back: "Volver al registro",
  /** Desde «Revisa tu correo», con el correo que la persona acaba de escribir (solo en memoria). */
  inlineSent: "Si la solicitud sigue pendiente, te enviaremos un enlace nuevo. Si acabas de pedir uno, espera un minuto.",
} as const;

/** Rutas de recuperación por propósito (estado de la misma página, sin datos en la URL). */
export const RECOVERY_PATH: Record<RequestablePurpose, `/${string}`> = {
  waitlist_course: "/curso/claude-code/lista-de-espera?recuperar=1",
  roadmap_delivery: "/recursos/roadmap?recuperar=1",
};

type ConfirmCopy = {
  titleLead: string;
  titleAccent: string;
  intro: string;
  button: string;
  steps: readonly [string, string, string];
  doneStatus: string;
  doneLead: string;
  doneAccent: string;
  doneBody: string;
  doneStep: number;
  back: { href: `/${string}`; label: string };
  /** Sección de la miga de pan; sin ella: Inicio / Confirmación. */
  crumb?: { href: `/${string}`; label: string };
  /** «Solicitar otro enlace» del propósito; null si no tiene recuperación propia (novedades). */
  recovery: `/${string}` | null;
  /** Texto extra del enlace no válido cuando no hay recuperación. */
  invalidHint?: string;
};

/** Pantalla /confirmar (DEV-10, DEV-12). El resultado se muestra solo tras la respuesta real del servidor. */
export const CONFIRM_COPY: Record<LinkPurpose, ConfirmCopy> = {
  waitlist_course: {
    titleLead: "Confirma tu",
    titleAccent: "correo.",
    button: "Confirmar mi correo",
    steps: FLOW_COPY.waitlist_course.steps,
    doneStatus: "Correo confirmado",
    recovery: RECOVERY_PATH.waitlist_course,
    intro: "Pulsa el botón para confirmar tu dirección y quedar en la lista de espera de la formación.",
    doneLead: "Ya estás en la",
    doneAccent: "lista de espera.",
    doneBody: "Te avisaremos cuando abra la inscripción. No es una compra ni reserva una plaza.",
    doneStep: 2,
    back: { href: "/curso/claude-code", label: "Volver al curso" },
    crumb: { href: "/curso/claude-code", label: "Formación" },
  },
  roadmap_delivery: {
    titleLead: "Confirma tu",
    titleAccent: "correo.",
    button: "Confirmar mi correo",
    steps: FLOW_COPY.roadmap_delivery.steps,
    doneStatus: "Correo confirmado",
    recovery: RECOVERY_PATH.roadmap_delivery,
    intro: "Pulsa el botón para confirmar tu dirección y solicitar la guía.",
    doneLead: "Confirmamos tu",
    doneAccent: "correo.",
    // Solo se ve si la confirmación NO abrió acceso (derecho revocado). Con acceso, la pantalla pasa a
    // /recursos/roadmap/gracias (DEV-11). Sin acceso real, la entrega (paso 3) no se marca como completada.
    doneBody: "La guía no está disponible en este momento. No te anotamos en la lista de espera ni en novedades.",
    doneStep: 1,
    back: { href: "/recursos/roadmap", label: "Volver al roadmap" },
    crumb: { href: "/recursos/roadmap", label: "Roadmap" },
  },
  // Novedades (DEV-12): confirmación propia, separada del curso y de la guía. BORRADOR hasta el gate Legal.
  marketing: {
    titleLead: "¿Quieres recibir",
    titleAccent: "novedades?",
    button: "Sí, quiero recibir novedades",
    steps: ["Solicitud", "Verificación", "Confirmación"],
    doneStatus: "Novedades confirmadas",
    recovery: null,
    intro:
      "Pulsa el botón para confirmar que quieres recibir consejos, recursos y novedades de la academia. Puedes darte de baja cuando quieras.",
    doneLead: "Recibirás nuestras",
    doneAccent: "novedades.",
    doneBody:
      "Puedes darte de baja en cualquier momento con el enlace que trae cada correo. Tu lista de espera y tu acceso a la guía no cambian.",
    doneStep: 2,
    // La formación existe siempre; /recursos da 404 mientras no haya recursos aprobados.
    back: { href: "/curso/claude-code", label: "Ver la formación" },
    invalidHint: "Si quieres recibirlas, vuelve a marcar la casilla de novedades la próxima vez que completes un formulario.",
  },
};

export const CONFIRM_TEXT = {
  status: "Verificación pendiente",
  busy: "Confirmando…",
  noAutoEffect: "Abrir el enlace no confirma nada por sí solo: solo cuenta cuando pulsas el botón.",
  doneStatus: "Correo confirmado",
  invalidStatus: "Enlace no válido",
  invalidLead: "Este enlace ya",
  invalidAccent: "no es válido.",
  invalidBody: "Puede que haya vencido, que ya se haya usado o que lo haya reemplazado uno más nuevo. Si ya confirmaste, no necesitas hacer nada más.",
  invalidAction: "Solicitar otro enlace",
  serviceError: "No pudimos confirmar tu correo. Inténtalo de nuevo.",
  rateLimited: "Recibimos demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  unavailable: "La confirmación no está disponible en este momento. Inténtalo más tarde.",
  offline: STATUS_TEXT.offline,
  retry: "Reintentar",
  /** Roadmap con acceso abierto: mientras carga /recursos/roadmap/gracias. */
  deliveringLead: "Preparando tu",
  deliveringAccent: "guía…",
  deliveringAction: "Ir a mi guía",
} as const;

/**
 * Baja de novedades /novedades/baja (DEV-12, ADR-0014). Sin vista en el prototipo: sigue la pantalla de
 * confirmación. BORRADOR hasta el gate Legal. La baja solo se anuncia tras la respuesta real del servidor.
 */
export const UNSUBSCRIBE_TEXT = {
  status: "Novedades",
  titleLead: "Darte de baja de las",
  titleAccent: "novedades.",
  intro:
    "Si confirmas, dejaremos de enviarte consejos, recursos y novedades de la academia. Tu lista de espera del curso y tu acceso a la guía no cambian.",
  button: "Darme de baja",
  busy: "Registrando la baja…",
  noAutoEffect: "Abrir este enlace no cambia nada por sí solo: solo cuenta cuando pulsas el botón.",
  doneStatus: "Baja registrada",
  doneLead: "No te enviaremos más",
  doneAccent: "novedades.",
  doneBody:
    "Tu lista de espera y tu acceso a la guía siguen igual. Si más adelante quieres recibirlas, marca la casilla de novedades en un formulario y confírmalo.",
  invalidStatus: "Enlace no válido",
  invalidLead: "Este enlace ya",
  invalidAccent: "no es válido.",
  invalidBody: "Puede que haya vencido. Usa el enlace de baja del correo de novedades más reciente que recibiste.",
  help: "Ayuda",
  serviceError: "No pudimos registrar la baja. Inténtalo de nuevo.",
  rateLimited: "Recibimos demasiados intentos. Espera unos minutos e inténtalo de nuevo.",
  unavailable: "La baja no está disponible en este momento. Inténtalo más tarde.",
  offline: STATUS_TEXT.offline,
  retry: "Reintentar",
} as const;
