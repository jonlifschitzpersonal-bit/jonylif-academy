/**
 * Reporte semanal privado de analítica (DEV-13C, ADR-0015). Solo agregados, en CSV y Markdown.
 *   REPORT_DATABASE_URL=... npm run analytics:report -- --from 2027-01-04 --weeks 4 [--youtube vistas.csv] [--env production] [--out reports]
 * - Conexión con un rol de login que herede de academy_reporting (solo lectura de eventos y estado de la cola).
 * - --youtube: CSV cargado a mano desde YouTube Studio (week_start,video_code,video_id,views). Sin API.
 * - Escribe en `reports/` (ignorada por git y fuera del sitio). Nunca compartir el reporte públicamente.
 * - Nunca imprime la URL de la base ni datos de personas (no los hay en la analítica).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDb } from "../src/server/db/client.ts";
import { addDays, buildWeeklyReport, fetchReportData, isMonday, parseYoutubeCsv, toCsv } from "../src/server/analytics/report.ts";

const { values } = parseArgs({
  options: {
    from: { type: "string" },
    weeks: { type: "string", default: "1" },
    youtube: { type: "string" },
    env: { type: "string", default: "production" },
    out: { type: "string", default: "reports" },
  },
});
const url = process.env.REPORT_DATABASE_URL;
if (!url) {
  console.error("Falta REPORT_DATABASE_URL (rol que hereda de academy_reporting).");
  process.exit(2);
}
if (!values.from || !isMonday(values.from)) {
  console.error("--from debe ser un lunes en formato YYYY-MM-DD.");
  process.exit(2);
}
const weeksN = Number(values.weeks);
if (!Number.isInteger(weeksN) || weeksN < 1 || weeksN > 53) {
  console.error("--weeks debe ser un entero entre 1 y 53.");
  process.exit(2);
}
if (!["production", "staging", "ci", "local"].includes(values.env!)) {
  console.error("--env debe ser production, staging, ci o local.");
  process.exit(2);
}
const weeks = Array.from({ length: weeksN }, (_, i) => addDays(values.from!, 7 * i));
const youtube = values.youtube ? parseYoutubeCsv(readFileSync(values.youtube, "utf8")) : [];

const db = createDb(url, { max: 1 });
try {
  const c = await db.connect();
  try {
    const data = await fetchReportData(c, values.from, values.env!);
    const report = buildWeeklyReport({ ...data, youtube, weeks, environment: values.env! });
    const dir = resolve(values.out!);
    mkdirSync(dir, { recursive: true });
    const base = join(dir, `analitica-${values.env}-${values.from}-${weeksN}s`);
    writeFileSync(`${base}.csv`, toCsv(report.csv));
    writeFileSync(`${base}.md`, report.markdown);
    console.log(`Reporte escrito: ${base}.csv y .md`);
  } finally {
    c.release();
  }
} catch (e) {
  const code = (e as { code?: unknown }).code;
  console.error(JSON.stringify({ event: "report.error", code: typeof code === "string" ? code : "unknown" }));
  process.exitCode = 1;
} finally {
  await db.end();
}
