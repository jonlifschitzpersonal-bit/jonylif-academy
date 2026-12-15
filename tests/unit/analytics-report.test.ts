import { describe, expect, it } from "vitest";
import { buildWeeklyReport, CSV_COLUMNS, isMonday, parseYoutubeCsv, rate, toCsv, weekStart, type ReportRow } from "@/server/analytics/report";

const W = "2027-01-04"; // lunes
const row = (event_name: string, day: string, over: Partial<ReportRow> = {}): ReportRow => ({
  day,
  event_name,
  page_key: null,
  cohort_date: null,
  utm_source: null,
  utm_content: null,
  events: 1,
  ...over,
});
const yt = { utm_source: "youtube", utm_content: "legacy_agents_description" };

function report(rows: ReportRow[], opts: { today?: string; youtube?: { week_start: string; video_code: string; video_id: string; views: number }[] } = {}) {
  return buildWeeklyReport({ rows, youtube: opts.youtube ?? [], outbox: [], weeks: [W], today: opts.today ?? "2027-02-01", environment: "production" });
}
const totalOf = (r: ReturnType<typeof report>) => r.csv.find((x) => x.placement === "total")!;

// AN-08: denominadores conocidos, cero, NA, cohortes y semanas locales.
describe("AN-08 · reporte semanal", () => {
  it("semanas de lunes a domingo", () => {
    expect(weekStart("2027-01-10")).toBe("2027-01-04"); // domingo
    expect(weekStart("2027-01-04")).toBe("2027-01-04");
    expect(weekStart("2027-01-11")).toBe("2027-01-11");
    expect(isMonday("2027-01-05")).toBe(false);
    expect(() => buildWeeklyReport({ rows: [], youtube: [], outbox: [], weeks: ["2027-01-05"], today: "2027-02-01", environment: "x" })).toThrow();
  });

  it("tasas con denominador conocido; denominador cero = NA, nunca 0 %", () => {
    expect(rate(1, 4)).toBe("0.250");
    expect(rate(0, 4)).toBe("0.000");
    expect(rate(0, 0)).toBe("NA");
    expect(rate(null, 3)).toBe("NA");
  });

  it("confirmaciones por cohorte: cuentan para la semana de la solicitud, dentro de 7 días", () => {
    const r = report([
      row("roadmap_request", "2027-01-05", { ...yt, events: 4 }),
      row("roadmap_email_confirmed", "2027-01-06", { ...yt, cohort_date: "2027-01-05" }),
      // Llega en la semana siguiente pero es de esta cohorte: cuenta aquí.
      row("roadmap_email_confirmed", "2027-01-11", { ...yt, cohort_date: "2027-01-05" }),
      // Fuera de la ventana de maduración: no cuenta.
      row("roadmap_email_confirmed", "2027-01-20", { ...yt, cohort_date: "2027-01-05" }),
      // De una cohorte anterior aunque ocurra esta semana: no cuenta aquí.
      row("roadmap_email_confirmed", "2027-01-05", { ...yt, cohort_date: "2026-12-30", events: 3 }),
    ]);
    expect(totalOf(r)).toMatchObject({ roadmap_requests: "4", roadmap_confirmed: "2", roadmap_confirmation_rate: "0.500", cohort_status: "maduro" });
    expect(r.csv.find((x) => x.placement === "legacy_agents")).toMatchObject({ roadmap_requests: "4", roadmap_confirmed: "2" });
  });

  it("cohorte reciente: «en_maduracion»", () => {
    expect(totalOf(report([row("roadmap_request", "2027-01-05")], { today: "2027-01-12" })).cohort_status).toBe("en_maduracion");
  });

  it("semana con observación y sin solicitudes: 0 y tasa NA; semana sin eventos: todo NA con nota", () => {
    const some = totalOf(report([row("home_view", "2027-01-05")]));
    expect(some).toMatchObject({ roadmap_requests: "0", roadmap_confirmation_rate: "NA", marketing_opt_ins: "0" });
    const none = totalOf(report([row("home_view", "2026-12-01")]));
    expect(none).toMatchObject({ roadmap_requests: "NA", marketing_opt_ins: "NA", cohort_status: "NA" });
    expect(none.notes).toMatch(/no se informa 0/);
  });

  it("métricas no medibles quedan NA siempre: sesiones, entrega, descarga medida, calificados", () => {
    for (const r of report([row("roadmap_request", "2027-01-05", { events: 10 })]).csv) {
      expect(r).toMatchObject({ sessions: "NA", delivery_success: "NA", downloads_measured: "NA", qualified_leads: "NA" });
    }
  });

  it("llegadas por 1.000 vistas solo con vistas de YouTube cargadas; sin campaña va a «unknown»", () => {
    const r = report(
      [row("roadmap_view", "2027-01-05", { ...yt, events: 30 }), row("roadmap_view", "2027-01-05", { events: 7 }), row("roadmap_request", "2027-01-06")],
      { youtube: [{ week_start: W, video_code: "legacy_agents", video_id: "", views: 6000 }] },
    );
    expect(r.csv.find((x) => x.placement === "legacy_agents")).toMatchObject({ arrivals_utm: "30", youtube_views: "6000", arrivals_per_1000_views: "5.000" });
    // Las vistas sin campaña no son llegadas atribuibles.
    expect(r.csv.find((x) => x.placement === "unknown")).toMatchObject({ arrivals_utm: "0", roadmap_requests: "1", youtube_views: "NA", arrivals_per_1000_views: "NA" });
    expect(r.markdown).toContain("| Llegadas con campaña por 1.000 vistas (proxy) | 5.000 |");
    expect(r.markdown).toContain("| Visitas por 1.000 vistas | NA |");
  });

  it("CSV sin datos de personas y con las columnas documentadas", () => {
    const csv = toCsv(report([row("roadmap_request", "2027-01-05", yt)]).csv);
    expect(csv.split("\n")[0]).toBe(CSV_COLUMNS.join(","));
    expect(csv).not.toMatch(/@|contact|intent_id|email/);
  });

  it("CSV manual de YouTube: valida lunes, código registrado, ID con formato y vistas enteras", () => {
    const head = "week_start,video_code,video_id,views";
    expect(parseYoutubeCsv(`${head}\n2027-01-04,legacy_agents,,1200\n`)).toEqual([{ week_start: W, video_code: "legacy_agents", video_id: "", views: 1200 }]);
    expect(() => parseYoutubeCsv(`${head}\n2027-01-05,legacy_agents,,1`)).toThrow(/lunes/);
    expect(() => parseYoutubeCsv(`${head}\n2027-01-04,video_x,,1`)).toThrow(/video_code/);
    expect(() => parseYoutubeCsv(`${head}\n2027-01-04,v01,ana@example.test,1`)).toThrow(/video_id/);
    expect(() => parseYoutubeCsv(`${head}\n2027-01-04,v01,,muchas`)).toThrow(/views/);
    expect(() => parseYoutubeCsv(`semana,video\n`)).toThrow(/Encabezado/);
  });
});
