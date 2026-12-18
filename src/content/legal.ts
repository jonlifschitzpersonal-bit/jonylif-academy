import { PUBLIC_CONTACT_EMAIL } from "./contact";

/**
 * Textos legales (gate Legal). Mientras el valor sea null, la página responde 404 y no se enlaza. Un texto se agrega
 * aquí solo cuando su versión está aprobada por el propietario. Borradores y notas de revisión: `docs/legal/`.
 */
export type LegalSection = { heading: string; paragraphs: string[] };
/**
 * Qué tratamiento cubre el aviso de privacidad. Una función que trata datos exige que el aviso aprobado la cubra:
 * la v1.1 cubre solo el sitio informativo con descargas sin registro, así que no habilita formularios ni analítica (ADR-0026).
 */
export type PrivacyScope = "sitio" | "captacion" | "analitica";
export type LegalText = {
  title: string;
  summary: string;
  version: string;
  approvedAt: string;
  sections: LegalSection[];
  covers?: readonly PrivacyScope[];
};

const PRIVACIDAD_V1_1: LegalText = {
  title: "Aviso de privacidad",
  summary: "Qué datos se tratan al visitar jonylif academy, para qué y cómo ejercer tus derechos.",
  version: "1.1",
  approvedAt: "18 de diciembre de 2026",
  covers: ["sitio"],
  sections: [
    {
      heading: "Quién es responsable",
      paragraphs: [
        `Este sitio, academia.jonathanlif.com.ar, es de Jonathan Lifschitz, con domicilio en Buenos Aires, Argentina. Para cualquier consulta sobre tus datos escribe a ${PUBLIC_CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: "Qué datos tratamos",
      paragraphs: [
        "El sitio informa sobre una formación en preparación y ofrece recursos gratuitos para descargar, sin pedir tu correo. No tiene formularios ni cuentas, no te pide tu nombre ni tu correo y no usa analítica, publicidad ni píxeles de seguimiento.",
        "Al visitarlo, tu navegador envía datos técnicos que cualquier sitio web necesita para responder: la dirección IP, la fecha y la hora, la página pedida, el navegador y el sistema operativo. Esos datos los procesa Cloudflare, el proveedor de red y seguridad del sitio, para entregarte la página y protegerla de ataques.",
        "El servidor del sitio no guarda tu dirección IP. Solo registra errores y tiempos de respuesta, sin datos que te identifiquen. Esos registros se borran automáticamente a los 7 días.",
      ],
    },
    {
      heading: "Cookies",
      paragraphs: [
        "El sitio no usa cookies propias ni de publicidad o seguimiento. Cloudflare solo puede usar una cookie técnica de seguridad si necesita comprobar que una visita no es automatizada.",
      ],
    },
    {
      heading: "Para qué los usamos",
      paragraphs: [
        "Solo para mostrarte el sitio, mantenerlo funcionando y protegerlo de abusos. Son los datos mínimos necesarios para responder a tu visita. No los vendemos ni los usamos para crear perfiles.",
      ],
    },
    {
      heading: "Proveedores",
      paragraphs: [
        "Cloudflare, Inc. (Estados Unidos) se ocupa de la red, la seguridad y la entrega del sitio. Procesa los datos técnicos de cada visita en su red mundial, también fuera de Argentina, según su propia política de privacidad.",
        "Hostinger aloja el servidor del sitio. No recibe tu dirección IP desde el sitio.",
      ],
    },
    {
      heading: "Enlaces a otros sitios",
      paragraphs: [
        "El sitio enlaza a los perfiles de Udemy y YouTube del instructor. Al abrirlos, se aplican las políticas de privacidad de esos sitios.",
      ],
    },
    {
      heading: "Tus derechos",
      paragraphs: [
        `Puedes pedir acceso, rectificación, actualización o supresión de tus datos escribiendo a ${PUBLIC_CONTACT_EMAIL}. Como el sitio no guarda datos que te identifiquen, en la mayoría de los casos no tendremos datos tuyos; si los tenemos, te respondemos dentro de los plazos de la Ley 25.326.`,
        "La AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.",
      ],
    },
    {
      heading: "Menores de edad",
      paragraphs: ["El sitio está dirigido a personas adultas y no busca datos de menores."],
    },
    {
      heading: "Cambios",
      paragraphs: [
        "Si cambia el tratamiento, por ejemplo cuando se abra la lista de espera, publicaremos una versión nueva de este aviso con su fecha antes de que el cambio empiece a regir.",
      ],
    },
  ],
};

const TERMINOS_V1_1: LegalText = {
  title: "Términos de uso",
  summary: "Las condiciones para usar el sitio de jonylif academy mientras la formación está en preparación.",
  version: "1.1",
  approvedAt: "18 de diciembre de 2026",
  sections: [
    {
      heading: "Quiénes somos",
      paragraphs: [
        `jonylif academy es una academia de inteligencia artificial en español de Jonathan Lifschitz. Este sitio, academia.jonathanlif.com.ar, informa sobre su primera formación, «Claude Code: De Cero a Experto». Para cualquier consulta escribe a ${PUBLIC_CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: "La formación está en preparación",
      paragraphs: [
        "El sitio no vende nada. No hay inscripción, precio, fecha ni plazas. El programa, las cifras y el proyecto que se describen son lo previsto hoy y pueden cambiar antes del lanzamiento. Nada de lo que aparece en el sitio es una oferta ni un compromiso de venta.",
      ],
    },
    {
      heading: "Uso del sitio",
      paragraphs: [
        "Puedes navegar, leer y compartir los enlaces del sitio. No está permitido intentar acceder a partes no públicas, afectar su funcionamiento ni descargar su contenido de forma masiva o automatizada.",
      ],
    },
    {
      heading: "Contenidos y marcas",
      paragraphs: [
        "Los textos, el diseño, las imágenes y el retrato del instructor son de Jonathan Lifschitz. No los copies ni los publiques en otro lugar sin autorización. Puedes citar fragmentos breves indicando la fuente.",
        "Los recursos gratuitos tienen su propia licencia, incluida en cada descarga. Para esos archivos vale esa licencia.",
        "Claude y Claude Code son marcas de Anthropic. jonylif academy es independiente y no está afiliada a Anthropic ni cuenta con su respaldo. Las demás marcas mencionadas pertenecen a sus dueños.",
      ],
    },
    {
      heading: "Ejemplos",
      paragraphs: [
        "Las sesiones de trabajo que se muestran en el sitio, como la terminal del inicio, son ejemplos ilustrativos y no registros reales.",
      ],
    },
    {
      heading: "Enlaces a otros sitios",
      paragraphs: [
        "El sitio enlaza a los perfiles del instructor en Udemy y YouTube. Esos sitios tienen sus propias condiciones y no dependen de nosotros.",
      ],
    },
    {
      heading: "Disponibilidad y responsabilidad",
      paragraphs: [
        "Hacemos lo posible para que el sitio funcione y su información sea correcta, pero puede tener interrupciones o errores. En la medida en que la ley lo permita, el sitio se ofrece tal como está.",
      ],
    },
    {
      heading: "Privacidad",
      paragraphs: ["El tratamiento de datos se explica en el Aviso de privacidad, enlazado al pie de cada página."],
    },
    {
      heading: "Cambios",
      paragraphs: [
        "Si estos términos cambian, publicaremos la versión nueva con su fecha. La versión vigente es la que figura en esta página.",
      ],
    },
    {
      heading: "Ley aplicable",
      paragraphs: [
        "Estos términos se rigen por las leyes de la República Argentina. Cualquier controversia se resuelve ante los tribunales ordinarios de la Ciudad Autónoma de Buenos Aires, sin perjuicio de los derechos que la ley de defensa del consumidor reconoce a quien use el sitio.",
      ],
    },
  ],
};

export const LEGAL_TEXTS: Record<"privacidad" | "terminos", LegalText | null> = {
  privacidad: PRIVACIDAD_V1_1,
  terminos: TERMINOS_V1_1,
};

export function approvedLegalSlugs(): string[] {
  return Object.entries(LEGAL_TEXTS)
    .filter(([, text]) => text !== null)
    .map(([slug]) => slug);
}

/** ¿El aviso de privacidad aprobado cubre este tratamiento? */
export function privacyCovers(scope: PrivacyScope): boolean {
  return LEGAL_TEXTS.privacidad?.covers?.includes(scope) ?? false;
}
