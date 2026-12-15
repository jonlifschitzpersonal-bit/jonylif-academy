import type pg from "pg";
import { placementCode, VIDEO_CODES } from "../../domain/analytics/campaigns.ts";
import { REPORT_TIME_ZONE } from "./retention.ts";

/**
 * Reporte semanal privado (DEV-13C, ADR-0015; S05_P04 §7). Sin dashboard ni servicios externos: un script lo
 * escribe en CSV y Markdown fuera del sitio. Solo agregados: ninguna fila identifica a una persona.
 *
 * Reglas:
 * - Zona America/Argentina/Buenos_Aires, semanas de lunes a domingo; los datos se guardan en UTC.
 * - Solo el entorno pedido (por defecto, production): pruebas, CI y staging nunca se mezclan.
 * - Confirmaciones por COHORTE: cuentan para la semana en que se hizo la solicitud, si llegaron dentro de la
 *   ventana de maduración (7 días). Una cohorte que todavía no maduró se marca «en_maduracion».
 * - División por cero, semana sin observación, falta de permiso o métrica que no se mide = NA, nunca 0 %.
 * - Sin identificador de sesión (decisión 1): «llegadas» son vistas con campaña, no sesiones ni personas.
 */
export const MATURATION_DAYS = 7;
export const NA = "NA";

/** Fila agregada que devuelve la base (eventos sueltos + totales diarios), por día local. */
export type ReportRow = {
  day: string;
  event_name: string;
  page_key: string | null;
  cohort_date: string | null;
  utm_source: string | null;
  utm_content: string | null;
  events: number;
};

/** Vistas de YouTube cargadas a mano desde YouTube Studio (sin API). */
export type YoutubeRow = { week_start: string; video_code: string; video_id: string; views: number };

/** Estado de la cola de correos por día local (hecho operativo, no entrega al buzón). */
export type OutboxRow = { day: string; status: "sent" | "failed"; count: number };

// ---------------------------------------------------------------------------------------------------------
// Fechas (cadenas YYYY-MM-DD, aritmética en UTC: sin depender de la zona de la máquina)

const DAY_MS = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => toDate(toMs(d) + n * DAY_MS);
const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);

/** Lunes de la semana de una fecha local. */
export function weekStart(d: string): string {
  const dow = new Date(toMs(d)).getUTCDay(); // 0 = domingo
  return addDays(d, -((dow + 6) % 7));
}

export function isMonday(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d)) && weekStart(d) === d;
}

// ---------------------------------------------------------------------------------------------------------
// YouTube (CSV manual)

export function parseYoutubeCsv(text: string): YoutubeRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return [];
  const header = lines[0]!.split(",").map((h) => h.trim());
  const expected = ["week_start", "video_code", "video_id", "views"];
  if (header.join(",") !== expected.join(",")) throw new Error(`Encabezado esperado: ${expected.join(",")}`);
  return lines.slice(1).map((line, i) => {
    const [week_start = "", video_code = "", video_id = "", views = ""] = line.split(",").map((c) => c.trim());
    const n = i + 2;
    if (!isMonday(week_start)) throw new Error(`Línea ${n}: week_start debe ser un lunes YYYY-MM-DD`);
    if (!(VIDEO_CODES as readonly string[]).includes(video_code)) throw new Error(`Línea ${n}: video_code no registrado`);
    if (video_id !== "" && !/^[A-Za-z0-9_-]{11}$/.test(video_id)) throw new Error(`Línea ${n}: video_id con formato inválido`);
    if (!/^\d{1,9}$/.test(views)) throw new Error(`Línea ${n}: views debe ser un entero`);
    return { week_start, video_code, video_id, views: Number(views) };
  });
}

// ---------------------------------------------------------------------------------------------------------
// Construcción

export function rate(num: number | null, den: number | null): string {
  if (num === null || den === null || den === 0) return NA;
  return (num / den).toFixed(3);
}

export const CSV_COLUMNS = [
  "week_start",
  "placement",
  "video_id",
  "youtube_views",
  "arrivals_utm",
  "arrivals_per_1000_views",
  "sessions",
  "roadmap_requests",
  "roadmap_confirmed",
  "roadmap_confirmation_rate",
  "waitlist_requests",
  "waitlist_confirmed",
  "waitlist_confirmation_rate",
  "cohort_status",
  "marketing_opt_ins",
  "guide_opens",
  "pdf_download_clicks",
  "kit_download_clicks",
  "provider_accepted",
  "delivery_errors",
  "delivery_success",
  "downloads_measured",
  "qualified_leads",
  "notes",
] as const;
export type CsvRow = Record<(typeof CSV_COLUMNS)[number], string>;

type Counts = {
  arrivals: number;
  roadmapRequests: number;
  roadmapConfirmed: number;
  waitlistRequests: number;
  waitlistConfirmed: number;
};
const zero = (): Counts => ({ arrivals: 0, roadmapRequests: 0, roadmapConfirmed: 0, waitlistRequests: 0, waitlistConfirmed: 0 });

export type ReportInput = {
  rows: ReportRow[];
  youtube: YoutubeRow[];
  outbox: OutboxRow[];
  /** Lunes de cada semana a informar. */
  weeks: string[];
  /** Hoy, en fecha local. */
  today: string;
  environment: string;
};

export type WeeklyReport = { csv: CsvRow[]; markdown: string };

export function buildWeeklyReport(input: ReportInput): WeeklyReport {
  for (const w of input.weeks) if (!isMonday(w)) throw new Error(`La semana ${w} no empieza en lunes`);
  const csv: CsvRow[] = [];
  const md: string[] = [];

  md.push(`# Reporte semanal de analítica (${input.environment})`, "");
  md.push(
    `Generado: ${input.today} (fecha local, ${REPORT_TIME_ZONE}). Semanas de lunes a domingo. Fuente: eventos propios`,
    "(ADR-0015) y vistas de YouTube cargadas a mano. Solo agregados: ninguna fila identifica a una persona.",
    "",
    "- **Llegadas** = vistas de página con una campaña registrada. No son sesiones ni personas (no hay identificador de sesión).",
    `- **Confirmación por cohorte**: confirmaciones de las solicitudes de esa semana, llegadas dentro de ${MATURATION_DAYS} días. Una cohorte «en_maduracion» todavía puede crecer.`,
    "- **NA** = no se puede calcular con honestidad (denominador cero, semana sin observación o métrica que hoy no se mide). Nunca se informa como 0 %.",
    "- **Aceptados por el proveedor** es un hecho operativo del envío, no una entrega al buzón.",
    "",
  );

  for (const w of input.weeks) {
    const end = addDays(w, 6);
    const inWeek = (d: string | null) => d !== null && d >= w && d <= end;
    const mature = daysBetween(end, input.today) > MATURATION_DAYS;
    const observed = input.rows.some((r) => inWeek(r.day) || inWeek(r.cohort_date));

    const byPlacement = new Map<string, Counts>();
    const bucket = (p: string) => {
      let c = byPlacement.get(p);
      if (!c) byPlacement.set(p, (c = zero()));
      return c;
    };
    const totals = { optIns: 0, guideOpens: 0, pdfClicks: 0, kitClicks: 0 };
    for (const r of input.rows) {
      const placement = placementCode(r.utm_source ? { source: r.utm_source, ...(r.utm_content ? { content: r.utm_content } : {}) } : null);
      if (inWeek(r.day)) {
        if (r.event_name.endsWith("_view") && r.utm_source) bucket(placement).arrivals += r.events;
        if (r.event_name === "roadmap_request") bucket(placement).roadmapRequests += r.events;
        if (r.event_name === "waitlist_signup_requested") bucket(placement).waitlistRequests += r.events;
        if (r.event_name === "marketing_opt_in") totals.optIns += r.events;
        if (r.event_name === "roadmap_guide_open") totals.guideOpens += r.events;
        if (r.event_name === "roadmap_download_click") totals.pdfClicks += r.events;
        if (r.event_name === "resource_download_click") totals.kitClicks += r.events;
      }
      if (inWeek(r.cohort_date) && daysBetween(r.cohort_date!, r.day) <= MATURATION_DAYS) {
        if (r.event_name === "roadmap_email_confirmed") bucket(placement).roadmapConfirmed += r.events;
        if (r.event_name === "waitlist_signup_confirmed") bucket(placement).waitlistConfirmed += r.events;
      }
    }
    const yt = input.youtube.filter((y) => y.week_start === w);
    for (const y of yt) bucket(y.video_code);

    const outbox = input.outbox.filter((o) => inWeek(o.day));
    const accepted = outbox.filter((o) => o.status === "sent").reduce((s, o) => s + o.count, 0);
    const failed = outbox.filter((o) => o.status === "failed").reduce((s, o) => s + o.count, 0);

    const all = zero();
    const placements = [...byPlacement.keys()].sort((a, b) => (a === "unknown" ? 1 : b === "unknown" ? -1 : a.localeCompare(b)));
    const n = (v: number) => (observed ? String(v) : NA);
    const cohort = observed ? (mature ? "maduro" : "en_maduracion") : NA;
    const fixedNa = { sessions: NA, delivery_success: NA, downloads_measured: NA, qualified_leads: NA };

    for (const p of placements) {
      const c = byPlacement.get(p)!;
      for (const k of Object.keys(all) as (keyof Counts)[]) all[k] += c[k];
      const views = yt.find((y) => y.video_code === p);
      csv.push({
        week_start: w,
        placement: p,
        video_id: views?.video_id ?? "",
        youtube_views: views ? String(views.views) : NA,
        arrivals_utm: n(c.arrivals),
        arrivals_per_1000_views: observed && views ? rate(c.arrivals * 1000, views.views) : NA,
        ...fixedNa,
        roadmap_requests: n(c.roadmapRequests),
        roadmap_confirmed: n(c.roadmapConfirmed),
        roadmap_confirmation_rate: observed ? rate(c.roadmapConfirmed, c.roadmapRequests) : NA,
        waitlist_requests: n(c.waitlistRequests),
        waitlist_confirmed: n(c.waitlistConfirmed),
        waitlist_confirmation_rate: observed ? rate(c.waitlistConfirmed, c.waitlistRequests) : NA,
        cohort_status: cohort,
        marketing_opt_ins: NA,
        guide_opens: NA,
        pdf_download_clicks: NA,
        kit_download_clicks: NA,
        provider_accepted: NA,
        delivery_errors: NA,
        notes: p === "unknown" ? "sin campaña registrada (directo o desconocido)" : "",
      });
    }
    const ytViews = yt.reduce((s, y) => s + y.views, 0);
    // Solo llegadas desde videos (no correo ni desconocido) para el proxy por 1.000 vistas.
    const ytArrivals = placements
      .filter((p) => (VIDEO_CODES as readonly string[]).includes(p))
      .reduce((s, p) => s + byPlacement.get(p)!.arrivals, 0);
    const total: CsvRow = {
      week_start: w,
      placement: "total",
      video_id: "",
      youtube_views: yt.length > 0 ? String(ytViews) : NA,
      arrivals_utm: n(all.arrivals),
      arrivals_per_1000_views: NA,
      ...fixedNa,
      roadmap_requests: n(all.roadmapRequests),
      roadmap_confirmed: n(all.roadmapConfirmed),
      roadmap_confirmation_rate: observed ? rate(all.roadmapConfirmed, all.roadmapRequests) : NA,
      waitlist_requests: n(all.waitlistRequests),
      waitlist_confirmed: n(all.waitlistConfirmed),
      waitlist_confirmation_rate: observed ? rate(all.waitlistConfirmed, all.waitlistRequests) : NA,
      cohort_status: cohort,
      marketing_opt_ins: n(totals.optIns),
      guide_opens: n(totals.guideOpens),
      pdf_download_clicks: n(totals.pdfClicks),
      kit_download_clicks: n(totals.kitClicks),
      provider_accepted: String(accepted),
      delivery_errors: String(failed),
      notes: observed ? "" : "sin eventos esta semana: analítica apagada o sin tráfico; no se informa 0",
    };
    csv.push(total);

    md.push(`## Semana del ${w} al ${end}`, "");
    if (!observed) md.push("Sin eventos registrados: analítica apagada o sin tráfico. Las cifras de analítica quedan en NA.", "");
    md.push("| Indicador | Valor | Cómo se calcula |", "|---|---|---|");
    const pct = (v: string) => (v === NA ? NA : `${(Number(v) * 100).toFixed(1)} %`);
    const ind: [string, string, string][] = [
      ["Visitas por 1.000 vistas", NA, "Requiere sesiones; no hay identificador de sesión (decisión 1)."],
      ["Llegadas con campaña por 1.000 vistas (proxy)", observed && ytViews > 0 ? rate(ytArrivals * 1000, ytViews) : NA, "Vistas de página con campaña de video / vistas de YouTube cargadas × 1.000."],
      ["Solicitudes de R00", total.roadmap_requests, "Intenciones nuevas de R00 en la semana."],
      ["Confirmación de R00 (cohorte)", pct(total.roadmap_confirmation_rate), `Confirmadas de la cohorte en ${MATURATION_DAYS} días / solicitudes de la cohorte. Estado: ${cohort}.`],
      ["Conversión de landing R00", NA, "Requiere sesiones. Ver confirmadas por campaña en el CSV."],
      ["Solicitudes de lista de espera", total.waitlist_requests, "Intenciones nuevas de curso en la semana."],
      ["Confirmación de lista de espera (cohorte)", pct(total.waitlist_confirmation_rate), "Igual que R00."],
      ["Entrega válida", NA, `Sin evidencia del proveedor (D-S05-09). Aceptados por el proveedor: ${accepted}; fallidos: ${failed}.`],
      ["Descarga única", NA, `Sin identidad legítima ni fin de transferencia observable. Clics en PDF: ${total.pdf_download_clicks}; aperturas de guía: ${total.guide_opens}.`],
      ["Permiso comercial", NA, `Cohortes no enlazables entre propósitos. Altas de novedades confirmadas: ${total.marketing_opt_ins}.`],
      ["Leads calificados por 1.000 vistas", NA, "No se recolecta perfil ni intención declarada."],
      ["Perfil conocido", NA, "No se recolecta perfil."],
      ["Interés premium", NA, "No se puede cruzar lista de espera con descargas de forma legítima."],
      ["Utilidad y activación", NA, "Requiere feedback voluntario (futuro)."],
      ["Bajas y quejas", NA, "Correo de marketing: Sprint 06."],
    ];
    for (const [k, v, how] of ind) md.push(`| ${k} | ${v} | ${how} |`);
    md.push("");
  }
  return { csv, markdown: md.join("\n") };
}

export function toCsv(rows: CsvRow[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [CSV_COLUMNS.join(","), ...rows.map((r) => CSV_COLUMNS.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
}

// ---------------------------------------------------------------------------------------------------------
// Lectura (rol academy_reporting)

export async function fetchReportData(
  c: pg.ClientBase,
  from: string,
  environment: string,
): Promise<{ rows: ReportRow[]; outbox: OutboxRow[]; today: string }> {
  const tz = REPORT_TIME_ZONE;
  const rows = await c.query<ReportRow>(
    `select day::text as day, event_name, page_key, cohort_date::text as cohort_date, utm_source, utm_content,
            sum(events)::int as events
       from (
         select (occurred_at at time zone '${tz}')::date as day, event_name, page_key, cohort_date, utm_source,
                utm_content, 1 as events
           from academy.analytics_events where environment = $2
         union all
         select day, event_name, page_key, cohort_date, utm_source, utm_content, events
           from academy.analytics_daily where environment = $2
       ) x
      where day >= $1::date or cohort_date >= $1::date
      group by 1, 2, 3, 4, 5, 6`,
    [from, environment],
  );
  const outbox = await c.query<OutboxRow>(
    `select (updated_at at time zone '${tz}')::date::text as day, status, count(*)::int as count
       from academy.outbox
      where status in ('sent', 'failed') and updated_at >= ($1::date::timestamp at time zone '${tz}')
      group by 1, 2`,
    [from],
  );
  const today = await c.query<{ today: string }>(`select (now() at time zone '${tz}')::date::text as today`);
  return { rows: rows.rows, outbox: outbox.rows, today: today.rows[0]!.today };
}
