/**
 * Entrega de archivos. Ningún archivo se sirve hasta la publicación por recurso (DEV-17) y la entrega
 * del roadmap requiere su flujo propio (DEV-11). Mientras tanto las fichas listan formatos, sin enlace.
 * No es un flag de entorno: habilitarlo exige un cambio de código revisado, con su ruta de descarga real.
 */
export const DOWNLOADS_AVAILABLE = false;

/**
 * Rutas de la entrega protegida de R00 (DEV-11, ADR-0013). `scope` es el Path de la cookie de sesión: la
 * credencial solo viaja a estas páginas. Ninguna lleva datos de la persona en la URL.
 */
export const DELIVERY_PATHS = {
  scope: "/recursos/roadmap",
  result: "/recursos/roadmap/gracias",
  guide: "/recursos/roadmap/guia",
  pdf: "/recursos/roadmap/descarga",
  /** Marca de «no pudimos entregar el archivo» (sin datos), que ponen /guia y /descarga al fallar. */
  fileError: "/recursos/roadmap/gracias?entrega=error",
} as const;

/** Textos de la vista «resultado-roadmap» (prototipo final: «Tu guía está lista.»). Borrador hasta el gate Visual. */
export const DELIVERY_TEXT = {
  crumb: "Entrega",
  readyStatus: "Acceso confirmado",
  readyLead: "Tu guía está",
  readyAccent: "lista.",
  readyBody: (minutes: number) =>
    `Puedes abrir la guía digital o descargar el PDF durante los próximos ${minutes} minutos. Después, pide un enlace nuevo con tu correo: no tienes que registrarte otra vez.`,
  readyScope: "La guía es independiente de la lista de espera del curso y no te suscribe a novedades.",
  openGuide: "Abrir mi guía digital",
  downloadPdf: "Descargar PDF",
  pdfMeta: (kb: number) => `PDF · ${kb} KB`,
  moreResources: "Explorar otros recursos",
  course: "Conocer la formación",
  fileError: "No pudimos entregar el archivo. Inténtalo de nuevo; si sigue fallando, vuelve más tarde.",

  noAccessStatus: "Sin acceso vigente",
  noAccessLead: "Necesitas un",
  noAccessAccent: "enlace nuevo.",
  noAccessBody: (minutes: number) =>
    `El acceso a la guía dura ${minutes} minutos desde que confirmas tu correo. Si ya la pediste, solicita otro enlace: no tienes que registrarte otra vez ni cambiamos tus preferencias.`,
  noAccessAction: "Solicitar otro enlace",
  backToRoadmap: "Volver al roadmap",

  deniedStatus: "No disponible",
  deniedLead: "La guía no está",
  deniedAccent: "disponible.",
  deniedBody: "No podemos entregarte la guía en este momento. Si crees que es un error, consulta la página de ayuda.",
  help: "Ir a la ayuda",

  serviceStatus: "Servicio no disponible",
  serviceLead: "No pudimos comprobar",
  serviceAccent: "tu acceso.",
  serviceError: "No pudimos comprobar tu acceso. Inténtalo de nuevo en unos minutos.",
  retry: "Reintentar",
} as const;
