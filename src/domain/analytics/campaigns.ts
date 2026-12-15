/**
 * Campañas y UTMs (DEV-13B, ADR-0015; S05_P04 §6, convención canónica de S02_P05). Compartido por el navegador
 * y el servidor: el navegador solo manda lo que pasa este filtro y el servidor lo vuelve a filtrar.
 *
 * - Lista cerrada: solo campañas registradas acá. Un origen no reconocido es «desconocido» (null), nunca YouTube.
 * - Normaliza mayúsculas y espacios; descarta valores con otros caracteres (correos, tokens, delimitadores,
 *   URLs) o demasiado largos. Nunca reenvía parámetros arbitrarios.
 * - Contenido y término se conservan solo si están registrados para esa campaña; si no, se descartan y la
 *   campaña se mantiene.
 * - Alias históricos: se traducen al valor canónico solo para leer; no se reescriben eventos viejos.
 * - Sin IDs de video inventados: el código de video sale del contenido; el ID real se carga aparte.
 */
export const CAMPAIGN_VALUE_RE = /^[a-z0-9_]{1,64}$/;

export type Attribution = { source: string; medium: string; campaign: string; content?: string; term?: string };

/** Videos con enlace a R00 (tabla de S02_P05 §6) y el video nuevo v01. */
export const VIDEO_CODES = [
  "legacy_agents",
  "legacy_app",
  "legacy_frontend",
  "legacy_context",
  "legacy_install",
  "legacy_tokens",
  "v01",
] as const;
const PLACEMENTS = ["description", "pinned"] as const;

type CampaignDef = { source: string; mediums: readonly string[]; campaign: string; contents: readonly string[]; terms: readonly string[] };

export const CAMPAIGNS: readonly CampaignDef[] = [
  {
    source: "youtube",
    mediums: ["organic_video", "organic_community"],
    campaign: "roadmap_claude_code_2027",
    contents: VIDEO_CODES.flatMap((v) => PLACEMENTS.map((p) => `${v}_${p}`)),
    terms: ["r00"],
  },
  { source: "email", mediums: ["owned"], campaign: "roadmap_claude_code_2027", contents: ["t0_pdf"], terms: ["r00"] },
];

/** Alias históricos de S02 (convención ilustrativa anterior). Solo de lectura. */
const MEDIUM_ALIASES: Record<string, string> = { organic: "organic_video" };

function clean(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  if (raw.length > 64) return null;
  const v = raw.trim().toLowerCase();
  return CAMPAIGN_VALUE_RE.test(v) ? v : null;
}

/** Valida una atribución ya armada (la que manda el navegador). null si no es una campaña registrada. */
export function sanitizeAttribution(input: Partial<Record<keyof Attribution, string | null | undefined>> | null | undefined): Attribution | null {
  if (!input) return null;
  const source = clean(input.source);
  const rawMedium = clean(input.medium);
  const medium = rawMedium === null ? null : (MEDIUM_ALIASES[rawMedium] ?? rawMedium);
  const campaign = clean(input.campaign);
  if (!source || !medium || !campaign) return null;
  const def = CAMPAIGNS.find((c) => c.source === source && c.campaign === campaign && c.mediums.includes(medium));
  if (!def) return null;
  const out: Attribution = { source, medium, campaign };
  const content = clean(input.content);
  if (content && def.contents.includes(content)) out.content = content;
  const term = clean(input.term);
  if (term && def.terms.includes(term)) out.term = term;
  return out;
}

/** Lee los utm_* de una query string. Un parámetro repetido invalida ese campo (ambiguo). */
export function attributionFromSearch(search: string | URLSearchParams): Attribution | null {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  const pick = (k: string) => {
    const all = params.getAll(`utm_${k}`);
    return all.length === 1 ? all[0] : null;
  };
  return sanitizeAttribution({
    source: pick("source"),
    medium: pick("medium"),
    campaign: pick("campaign"),
    content: pick("content"),
    term: pick("term"),
  });
}

/** Código de video o de pieza para el reporte. «unknown» = llegada sin campaña registrada. */
export function placementCode(a: Pick<Attribution, "source" | "content"> | null): string {
  if (!a) return "unknown";
  if (a.source === "email") return a.content ? `email_${a.content}` : "email";
  if (!a.content) return `${a.source}_sin_contenido`;
  return a.content.replace(/_(description|pinned)$/, "");
}
