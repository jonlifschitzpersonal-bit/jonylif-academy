/**
 * Smoke de indexación (DEV-16, defecto D3) sobre el build de producción o el artefacto (`SMOKE_SERVER_DIR`).
 * La misma release, arrancada dos veces, tiene que cambiar el sitio entero según la configuración del servidor:
 * 1. Sin INDEXING_ENABLED: cabecera y meta `noindex`, sin canonical, robots.txt bloquea todo y sitemap vacío.
 * 2. Con INDEXING_ENABLED (producción, origen https de prueba): sin `noindex` en las páginas públicas, canonical
 *    absoluto, robots.txt con sitemap y sitemap con las URLs. Las rutas privadas siguen `noindex` y el 404 sigue 404.
 * El build se hace sin estas variables: se leen al arrancar. Sin red. Requiere `npm run build`.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.env.SMOKE_INDEXING_PORT ?? 3103);
const base = `http://127.0.0.1:${port}`;
const ORIGIN = "https://academia.example";
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const chunk = readdirSync(join(process.env.SMOKE_SERVER_DIR ?? ".", ".next/static/chunks")).find((f) => f.endsWith(".js"));
if (!chunk) throw new Error("No hay build: correr npm run build");
const PAGES = ["/", "/curso/claude-code", "/ayuda"] as const;

function start(env: Record<string, string>): { proc: ChildProcess; log: () => string } {
  const dir = process.env.SMOKE_SERVER_DIR;
  const full = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env };
  const cmd = dir
    ? { args: [join(resolve(dir), "server.js")], env: { ...full, PORT: String(port), HOSTNAME: "127.0.0.1" }, cwd: resolve(dir) }
    : { args: [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], env: full, cwd: process.cwd() };
  const proc = spawn(process.execPath, cmd.args, { stdio: ["ignore", "pipe", "pipe"], env: cmd.env, cwd: cmd.cwd });
  let out = "";
  proc.stdout!.on("data", (d) => (out += d));
  proc.stderr!.on("data", (d) => (out += d));
  return { proc, log: () => out };
}

async function stop(proc: ChildProcess) {
  const exited = proc.exitCode !== null ? Promise.resolve() : new Promise((r) => proc.once("exit", r));
  if (proc.exitCode === null && proc.pid !== undefined) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"]);
    else proc.kill("SIGTERM");
  }
  // La ronda siguiente usa el mismo puerto: esperar a que el proceso termine de verdad.
  await Promise.race([exited, new Promise((r) => setTimeout(r, 10_000))]);
  await new Promise((r) => setTimeout(r, 200));
}

async function waitReady(log: () => string, timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      await fetch(base, { redirect: "manual" });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 300)); // todavía no escucha: se reintenta hasta el plazo
    }
  }
  throw new Error(`El servidor no respondió en ${timeoutMs} ms\n${log()}`);
}

let failed = 0;
const report = (ok: boolean, line: string) => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${line}`);
};

const noindexHeader = (res: Response) => (res.headers.get("x-robots-tag") ?? "").includes("noindex");
const metaRobots = (html: string) => /<meta name="robots" content="([^"]*)"/.exec(html)?.[1] ?? "";
const canonicalOf = (html: string) => /<link rel="canonical" href="([^"]*)"/.exec(html)?.[1] ?? null;

async function offRound() {
  const { proc, log } = start({ APP_ENV: "local" });
  try {
    await waitReady(log);
    for (const path of PAGES) {
      const res = await fetch(base + path);
      const html = await res.text();
      const ok = res.status === 200 && noindexHeader(res) && metaRobots(html).includes("noindex") && canonicalOf(html) === null;
      report(ok, `[sin indexación] GET ${path} -> ${res.status}, noindex en cabecera y meta, sin canonical`);
    }
    const asset = await fetch(`${base}/_next/static/chunks/${chunk}`);
    report(asset.status === 200 && noindexHeader(asset), `[sin indexación] archivo estático con noindex en la cabecera`);
    const robots = await (await fetch(base + "/robots.txt")).text();
    report(/Disallow: \//.test(robots) && !/Sitemap:/i.test(robots), `[sin indexación] robots.txt bloquea todo y no anuncia sitemap`);
    const sitemap = await (await fetch(base + "/sitemap.xml")).text();
    report(!/<url>/.test(sitemap), `[sin indexación] sitemap.xml sin URLs`);
  } finally {
    await stop(proc);
  }
}

async function onRound() {
  const { proc, log } = start({ APP_ENV: "production", APP_ORIGIN: ORIGIN, INDEXING_ENABLED: "true" });
  try {
    await waitReady(log);
    for (const path of PAGES) {
      const res = await fetch(base + path);
      const html = await res.text();
      const canonical = canonicalOf(html);
      const ok =
        res.status === 200 &&
        !noindexHeader(res) &&
        metaRobots(html) === "index, follow" &&
        canonical !== null &&
        canonical.replace(/\/$/, "") === `${ORIGIN}${path}`.replace(/\/$/, "");
      report(ok, `[con indexación] GET ${path} -> ${res.status}, indexable, canonical ${canonical ?? "ausente"}`);
    }
    const robots = await (await fetch(base + "/robots.txt")).text();
    report(
      /Allow: \//.test(robots) && !/Disallow: \/\s*$/m.test(robots) && robots.includes(`Sitemap: ${ORIGIN}/sitemap.xml`),
      `[con indexación] robots.txt permite y anuncia el sitemap`,
    );
    const sitemap = await (await fetch(base + "/sitemap.xml")).text();
    const urls = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
    report(
      PAGES.every((p) => urls.some((u) => u!.replace(/\/$/, "") === `${ORIGIN}${p}`.replace(/\/$/, ""))),
      `[con indexación] sitemap.xml lista ${urls.length} URL(s) del origen`,
    );
    const confirm = await fetch(base + "/confirmar");
    report(noindexHeader(confirm), `[con indexación] /confirmar sigue noindex (${confirm.status})`);
    const missing = await fetch(base + "/no-existe");
    report(missing.status === 404, `[con indexación] GET /no-existe -> ${missing.status}, esperado 404`);
  } finally {
    await stop(proc);
  }
}

try {
  await offRound();
  await onRound();
} catch (err) {
  failed++;
  console.error(err instanceof Error ? err.message : err);
}
console.log(failed === 0 ? "Smoke de indexación: OK, servidor detenido" : `Smoke de indexación: ${failed} fallo(s)`);
process.exit(failed === 0 ? 0 : 1);
