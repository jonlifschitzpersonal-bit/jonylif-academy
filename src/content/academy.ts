/**
 * Contenido público de inicio y curso (DEV-05).
 * Fuente: prototipo final S04 P05 (copy) y programa académico vigente v2 (nombres de niveles y módulos).
 * Reglas: sin fechas, precio, plazas, testimonios ni disponibilidad. Las cifras son el programa PREVISTO.
 * Los textos marcados como «NUEVO» no están en el prototipo y requieren revisión del propietario.
 */
import type { IllustrationName } from "@/components/art/illustrations";

export const COURSE = {
  name: "Claude Code: De Cero a Experto",
  nameLead: "Claude Code:",
  nameAccent: "De Cero a Experto",
  subtitle: "Aprende a crear aplicaciones, automatizaciones y agentes de inteligencia artificial.",
  status: "Formación en preparación",
  path: "/curso/claude-code",
  programAnchor: "programa",
} as const;

export const PLANNED_STATS = [
  { value: "4", label: "Niveles" },
  { value: "11", label: "Módulos" },
  { value: "55", label: "Clases previstas" },
];

export type Feature = { title: string; text: string; art?: IllustrationName; artLabel?: string };

export const HOME_RESULTS: Feature[] = [
  { title: "Aplicaciones", text: "Construye y prueba interfaces funcionales.", art: "reservas", artLabel: "Demo de reservas" },
  { title: "Agentes", text: "Coordina especialistas con objetivos claros.", art: "agentes", artLabel: "Diagrama de agentes" },
  { title: "Automatizaciones", text: "Organiza tareas y valida resultados.", art: "flujo", artLabel: "Flujo de proceso" },
];

export const COURSE_RESULTS: Feature[] = [
  { title: "Aplicaciones", text: "Desarrollar y comprobar una aplicación.", art: "reservas", artLabel: "Aplicación de reservas" },
  { title: "Agentes", text: "Coordinar Product Design, UX, UI y Critic.", art: "agentes", artLabel: "Equipo especializado" },
  { title: "Automatizaciones", text: "Diseñar procesos con controles.", art: "flujo", artLabel: "Flujo automatizado" },
];

export const COURSE_INCLUDES: Feature[] = [
  { title: "Aprendizaje guiado", text: "Explicaciones progresivas previstas.", art: "clases", artLabel: "Clases" },
  { title: "Práctica", text: "Laboratorios y archivos reutilizables.", art: "ejercicios", artLabel: "Ejercicios" },
  { title: "Verificación", text: "Criterios para evaluar resultados.", art: "pruebas", artLabel: "Pruebas" },
];

export type ProgramModule = { id: string; title: string };
export type ProgramLevel = { id: string; number: string; title: string; modules: ProgramModule[] };

/**
 * Niveles y módulos (M01–M11). Solo módulos; las clases no se publican. Los títulos parten del «Temario visible» del
 * programa académico; el propietario los renombró el 2026-12-17 para que «agentes» no se repita en cada línea
 * (ADR-0025): queda en M03 y M04.
 */
export const PROGRAM: readonly ProgramLevel[] = [
  {
    id: "nivel-01",
    number: "01",
    title: "Primeros pasos con Claude Code",
    modules: [
      { id: "M01", title: "Primeros pasos con la IA" },
      { id: "M02", title: "Domina Claude Code" },
      { id: "M03", title: "Crea tus propios agentes de IA" },
    ],
  },
  {
    id: "nivel-02",
    number: "02",
    title: "Trabajo en equipo y mejores resultados",
    modules: [
      { id: "M04", title: "Coordina varios agentes" },
      { id: "M05", title: "Optimiza el contexto y los tokens" },
      { id: "M06", title: "Haz que el trabajo se corrija solo" },
    ],
  },
  {
    id: "nivel-03",
    number: "03",
    title: "Resultados confiables y medibles",
    modules: [
      { id: "M07", title: "Haz tu sistema más confiable" },
      { id: "M08", title: "Mide y mejora los resultados" },
    ],
  },
  {
    id: "nivel-04",
    number: "04",
    title: "Aplicaciones, automatización y proyecto final",
    modules: [
      { id: "M09", title: "Construye aplicaciones completas" },
      { id: "M10", title: "Automatiza procesos reales" },
      { id: "M11", title: "Construye tu propio sistema de IA" },
    ],
  },
];

/** Número del primer módulo de cada nivel en la numeración global (1, 4, 7, 9). */
export function levelStart(index: number): number {
  return PROGRAM.slice(0, index).reduce((n, l) => n + l.modules.length, 0) + 1;
}

export type FaqItem = { id: string; question: string; answer: string };

const FAQ_BASE: FaqItem[] = [
  {
    id: "faq-programar",
    question: "¿Necesito saber programar?",
    answer: "No necesitas una carrera de programación, pero practicarás lectura de código, terminal y Git.",
  },
  {
    id: "faq-recursos-curso",
    question: "¿Qué diferencia hay entre los recursos y el curso?",
    answer: "Los recursos enseñan tareas concretas; la formación propone un recorrido guiado con proyectos.",
  },
  {
    id: "faq-disponible",
    question: "¿Cuándo estará disponible?",
    answer: "La formación está en preparación. No hay fecha de inscripción confirmada.",
  },
];

export const HOME_FAQ: FaqItem[] = FAQ_BASE;

/** Pregunta que menciona los recursos gratuitos: solo se muestra cuando hay al menos un recurso aprobado. */
export const RESOURCES_FAQ_ID = "faq-recursos-curso";

export function faqFor(items: FaqItem[], hasResources: boolean): FaqItem[] {
  return hasResources ? items : items.filter((q) => q.id !== RESOURCES_FAQ_ID);
}

export const COURSE_FAQ: FaqItem[] = [
  ...FAQ_BASE,
  { id: "faq-precio", question: "¿Cuánto cuesta?", answer: "El precio y las condiciones de acceso se comunicarán cuando se confirmen." },
  { id: "faq-soporte", question: "¿Qué soporte incluye?", answer: "Las condiciones de soporte están pendientes de definición." },
];

/**
 * Instructor (DEV-21). Textos y cifras del propietario, tomados de su sitio (jonathanlif.com.ar, «Sobre mí»), con el
 * rol que pidió: especialista en automatización con IA. La foto la aportó él.
 */
export const INSTRUCTOR = {
  anchor: "sobre-mi",
  name: "Jonathan Lifschitz",
  photo: {
    src: "/img/jonathan-lifschitz-520.webp",
    alt: "Retrato de Jonathan Lifschitz",
  },
  homeTitle: "Hola, soy Jonathan.",
  courseTitle: "Conoce a Jonathan",
  role: "Especialista en automatización con inteligencia artificial",
  homeBio: [
    "Soy Jonathan Lifschitz, especialista en automatización con inteligencia artificial. Me gusta involucrarme en los problemas antes de construir: entender qué necesitan las personas, analizar los datos, explorar alternativas y elegir la solución que tenga sentido para el usuario y para el negocio.",
    "Trabajé en e-commerce, sistemas de diseño y productos digitales, desde la investigación hasta la implementación. Mi base en HTML, CSS, JavaScript y React me permite prototipar ideas y llevarlas hasta algo que funciona.",
    "También enseño: soy instructor en Udemy, donde tengo 5 cursos, y tengo un canal de YouTube donde hablo sobre Claude. Enseñar me ayudó a explicar ideas complejas de manera simple.",
  ],
  courseBio: [
    "Especialista en automatización con inteligencia artificial e instructor de tecnología: 5 cursos en Udemy y un canal de YouTube donde hablo sobre Claude.",
  ],
  /** Perfiles del propietario (de jonathanlif.com.ar). Cada mención de Udemy o YouTube enlaza acá (ProfileText). */
  profiles: {
    Udemy: "https://www.udemy.com/user/jonathan-yoel-lifschitz/",
    YouTube: "https://www.youtube.com/@jonyl6940",
  },
  stats: [
    { value: "+65K", label: "Estudiantes en Udemy" },
    { value: "+19K", label: "Suscriptores en YouTube" },
    { value: "+10K", label: "Valoraciones en Udemy" },
  ],
} as const;

/**
 * Estado de la lista de espera mientras la captación no esté aprobada (gate Captación, DEV-09).
 * NUEVO: texto informativo que reemplaza al CTA «Avísame cuando abra la inscripción». Requiere OK del propietario.
 */
export const WAITLIST_PENDING = {
  title: "Lista de espera en preparación",
  status: "La lista de espera todavía no está abierta. Cuando el registro esté disponible, podrás anotarte desde aquí.",
} as const;
