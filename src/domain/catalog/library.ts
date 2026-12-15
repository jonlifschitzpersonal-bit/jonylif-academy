import type { PublicResource } from "./schema";

/**
 * Lógica pura de la biblioteca (DEV-06): búsqueda, filtros, enlaces y relacionados.
 * Solo opera sobre la proyección pública: nunca recibe datos del catálogo interno.
 */

/** El roadmap (R00) tiene página propia en /recursos/roadmap; el resto usa la plantilla de ficha. */
export const ROADMAP_ID = "R00";
export const ROADMAP_SEGMENT = "roadmap";

export const LEVELS = ["inicial", "intermedio"] as const;
export type LevelFilter = (typeof LEVELS)[number];

export const LEVEL_LABELS: Record<string, string> = {
  inicial: "Inicial",
  intermedio: "Intermedio",
  todos: "Todos los niveles",
};

export function levelLabel(level: string): string {
  return LEVEL_LABELS[level] ?? level;
}

/** Minúsculas y sin acentos, para comparar «configuracion» con «Configuración». */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export type LibraryFilters = { q: string; topic: string | null; level: LevelFilter | null };

export const MAX_QUERY_LENGTH = 100;

type RawParams = Record<string, string | string[] | undefined>;

function first(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/**
 * Valida los parámetros de la URL (?q, ?tema, ?nivel). Un valor desconocido se ignora en lugar de
 * mostrar un error: la URL es pública y puede venir de un enlace viejo.
 */
export function parseLibraryParams(params: RawParams, topics: readonly string[]): LibraryFilters {
  const q = first(params.q).trim().slice(0, MAX_QUERY_LENGTH);
  const rawTopic = first(params.tema);
  const topic = topics.find((t) => normalize(t) === normalize(rawTopic)) ?? null;
  const rawLevel = normalize(first(params.nivel));
  const level = (LEVELS as readonly string[]).includes(rawLevel) ? (rawLevel as LevelFilter) : null;
  return { q, topic, level };
}

export function hasActiveFilters(f: LibraryFilters): boolean {
  return f.q !== "" || f.topic !== null || f.level !== null;
}

/** Filtros combinados con AND. Un recurso «para todos los niveles» coincide con cualquier nivel. */
export function filterResources<T extends Pick<PublicResource, "title" | "description" | "topic" | "level">>(
  resources: readonly T[],
  f: LibraryFilters,
): T[] {
  const q = normalize(f.q);
  return resources.filter(
    (r) =>
      (q === "" || normalize(r.title).includes(q) || normalize(r.description).includes(q)) &&
      (f.topic === null || r.topic === f.topic) &&
      (f.level === null || r.level === f.level || r.level === "todos"),
  );
}

/** Temáticas de los recursos publicados, sin duplicados y en orden alfabético. */
export function topicsOf(resources: readonly Pick<PublicResource, "topic">[]): string[] {
  return [...new Set(resources.map((r) => r.topic).filter((t) => t !== ""))].sort((a, b) => a.localeCompare(b, "es"));
}

export function resourceHref(r: Pick<PublicResource, "id" | "slug">, basePath: string): `/${string}` {
  const segment = r.id === ROADMAP_ID ? ROADMAP_SEGMENT : r.slug;
  return `${basePath}/${segment}` as `/${string}`;
}

/** Recursos con ficha propia (todo lo publicado salvo el roadmap). */
export function detailResources<T extends Pick<PublicResource, "id" | "slug">>(resources: readonly T[]): T[] {
  return resources.filter((r) => r.id !== ROADMAP_ID && r.slug !== ROADMAP_SEGMENT);
}

/** Relacionados: solo publicados, sin el actual ni duplicados, en el orden del catálogo. */
export function relatedOf<T extends Pick<PublicResource, "id" | "related">>(resource: T, published: readonly T[]): T[] {
  const byId = new Map(published.map((r) => [r.id, r]));
  const seen = new Set<string>([resource.id]);
  const out: T[] = [];
  for (const id of resource.related) {
    const r = byId.get(id);
    if (r && !seen.has(id)) {
      seen.add(id);
      out.push(r);
    }
  }
  return out;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace(".", ",")} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MiB`;
}
