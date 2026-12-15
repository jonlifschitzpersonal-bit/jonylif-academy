/**
 * Rendimiento de laboratorio (DEV-14, P04 §10, QA-12). Lighthouse sobre el build de producción local, con el
 * Chromium de Playwright: 3 corridas con caché fría por ruta, en móvil simulado (config por defecto: limitación
 * simulada de CPU y red) y en escritorio. Informa mediana y rango, la versión y el entorno.
 *
 * Es laboratorio, no campo: no reemplaza Core Web Vitals de personas reales (NA hasta publicar) ni mide INP.
 * Los puntajes son guías internas, no conformidad. El noindex intencional baja el puntaje SEO y no se quita.
 *
 * Rutas: con la configuración por defecto (inicio, curso, ayuda) y, con la captación encendida sobre la base
 * desechable (en su propia carpeta, test-results/perf-capture), el formulario de lista de espera.
 * Requiere `npm run build`. Uso: npm run perf:lab [-- --runs 3]
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import lighthouse, { type Result as LighthouseResult } from "lighthouse";
import desktopConfig from "lighthouse/core/config/desktop-config.js";

const runsArg = process.argv.indexOf("--runs");
const RUNS = runsArg > 0 ? Number(process.argv[runsArg + 1]) : 3;
const PROD_PORT = 3130;
const CAPTURE_PORT = 3131;
const root = fileURLToPath(new URL("../", import.meta.url));
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));

type Route = { key: string; url: string; note?: string };
const ROUTES: Route[] = [
  { key: "inicio", url: `http://127.0.0.1:${PROD_PORT}/` },
  { key: "curso", url: `http://127.0.0.1:${PROD_PORT}/curso/claude-code` },
  { key: "ayuda", url: `http://127.0.0.1:${PROD_PORT}/ayuda` },
  { key: "formulario", url: `http://127.0.0.1:${CAPTURE_PORT}/curso/claude-code/lista-de-espera`, note: "captación encendida (base desechable)" },
];
const NOT_MEASURABLE = [
  { key: "biblioteca", why: "sin recursos publicados la ruta responde 404 (ADR-0008)" },
  { key: "roadmap (R00)", why: "R00 en borrador: la landing responde 404 (DEV-11)" },
  { key: "404", why: "Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común" },
];

function startServer(cmd: string[], env: Record<string, string>): ChildProcess {
  return spawn(process.execPath, cmd, { cwd: root, stdio: "ignore", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env } });
}
function stop(p: ChildProcess) {
  if (p.exitCode !== null || p.pid === undefined) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]);
  else p.kill("SIGTERM");
}
async function waitFor(url: string, ms: number) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {
      /* todavía no */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no respondió: ${url}`);
}

type Sample = {
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
  lcpMs: number;
  cls: number;
  tbtMs: number;
  fcpMs: number;
  siMs: number;
  jsKiB: number;
  totalKiB: number;
  benchmarkIndex: number;
};

function sample(lhr: LighthouseResult): Sample {
  const a = lhr.audits;
  const details = a["resource-summary"]?.details as { items?: { resourceType: string; transferSize: number }[] } | undefined;
  const items = details?.items ?? [];
  const size = (t: string) => (items.find((i) => i.resourceType === t)?.transferSize ?? 0) / 1024;
  const num = (k: string) => a[k]?.numericValue ?? Number.NaN;
  const score = (k: string) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
  return {
    performance: score("performance"),
    accessibility: score("accessibility"),
    bestPractices: score("best-practices"),
    seo: score("seo"),
    lcpMs: Math.round(num("largest-contentful-paint")),
    cls: Number(num("cumulative-layout-shift").toFixed(3)),
    tbtMs: Math.round(num("total-blocking-time")),
    fcpMs: Math.round(num("first-contentful-paint")),
    siMs: Math.round(num("speed-index")),
    jsKiB: Number(size("script").toFixed(1)),
    totalKiB: Number(size("total").toFixed(1)),
    benchmarkIndex: Math.round(lhr.environment?.benchmarkIndex ?? 0),
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

const prod = startServer([nextBin, "start", "-p", String(PROD_PORT), "-H", "127.0.0.1"], {});
const capture = startServer(["scripts/e2e-capture-server.ts", String(CAPTURE_PORT)], { E2E_CAPTURE_DIR: `${root}test-results/perf-capture` });
const DEBUG_PORT = 9333;
const browser = await chromium.launch({ args: [`--remote-debugging-port=${DEBUG_PORT}`] });
const results: { route: string; mode: string; runs: Sample[] }[] = [];
let lighthouseVersion = "";
let chromeVersion = "";
try {
  await waitFor(ROUTES[0]!.url, 60_000);
  await waitFor(ROUTES.at(-1)!.url, 180_000);
  for (const route of ROUTES) {
    for (const mode of ["móvil", "escritorio"] as const) {
      const runs: Sample[] = [];
      for (let i = 0; i < RUNS; i++) {
        const r = await lighthouse(
          route.url,
          { port: DEBUG_PORT, output: "json", logLevel: "error", disableStorageReset: false },
          mode === "escritorio" ? desktopConfig : undefined,
        );
        if (!r) throw new Error(`Lighthouse sin resultado: ${route.key}`);
        if (r.lhr.runtimeError) throw new Error(`${route.key}: ${r.lhr.runtimeError.message}`);
        lighthouseVersion = r.lhr.lighthouseVersion;
        chromeVersion = r.lhr.environment.hostUserAgent.match(/Chrome\/[\d.]+/)?.[0] ?? "";
        runs.push(sample(r.lhr));
        process.stdout.write(".");
      }
      results.push({ route: route.key, mode, runs });
    }
  }
} finally {
  await browser.close();
  stop(prod);
  stop(capture);
}
process.stdout.write("\n");

const METRICS: (keyof Sample)[] = ["performance", "accessibility", "bestPractices", "seo", "lcpMs", "cls", "tbtMs", "fcpMs", "siMs", "jsKiB", "totalKiB"];
const env = {
  fecha: new Date().toISOString(),
  commit: spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).stdout.trim(),
  lighthouse: lighthouseVersion,
  chrome: chromeVersion,
  node: process.version,
  cpu: `${cpus()[0]?.model ?? "?"} × ${cpus().length}`,
  memoriaGiB: Math.round(totalmem() / 2 ** 30),
  corridas: RUNS,
  limitacion: "simulada (Lighthouse por defecto): móvil con CPU ×4 y red 4G lenta; escritorio con la config desktop",
  next: JSON.parse(readFileSync(`${root}node_modules/next/package.json`, "utf8")).version as string,
};

const lines = [
  "# Rendimiento de laboratorio (DEV-14)",
  "",
  "Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.",
  "Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.",
  "",
  ...Object.entries(env).map(([k, v]) => `- **${k}:** ${v}`),
  "",
  "Mediana de las corridas (mín–máx entre paréntesis cuando difieren).",
  "",
  `| Ruta | Modo | Perf. | Acces. | Buenas pr. | SEO | LCP ms | CLS | TBT ms | FCP ms | JS KiB | Total KiB |`,
  `|---|---|---|---|---|---|---|---|---|---|---|---|`,
  ...results.map(({ route, mode, runs }) => {
    const cell = (k: keyof Sample) => {
      const xs = runs.map((r) => r[k]);
      const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
      const m = median(xs);
      return lo === hi ? `${m}` : `${m} (${lo}–${hi})`;
    };
    return `| ${route} | ${mode} | ${["performance", "accessibility", "bestPractices", "seo", "lcpMs", "cls", "tbtMs", "fcpMs", "jsKiB", "totalKiB"].map((k) => cell(k as keyof Sample)).join(" | ")} |`;
  }),
  "",
  "Sin medir (no aplica en este build):",
  ...NOT_MEASURABLE.map((n) => `- ${n.key}: ${n.why}.`),
  "",
];

const outDir = `${root}reports/perf`;
mkdirSync(outDir, { recursive: true });
const stamp = env.fecha.slice(0, 19).replaceAll(":", "-");
writeFileSync(`${outDir}/perf-${stamp}.md`, lines.join("\n"));
writeFileSync(`${outDir}/perf-${stamp}.json`, JSON.stringify({ env, metrics: METRICS, results }, null, 2));
console.log(lines.join("\n"));
console.log(`Guardado en reports/perf/perf-${stamp}.{md,json} (carpeta ignorada por git).`);
