/**
 * Smoke del modo mantenimiento (DEV-16, ADR-0021) sobre el build de producción o el artefacto (`SMOKE_SERVER_DIR`).
 * 1. Con MAINTENANCE_MODE=true: páginas, estáticos, 404 y metadatos responden 503 con la página neutra; la API
 *    responde 503 en JSON y no registra nada. Sin caché, sin indexar.
 * 2. En staging con Access y mantenimiento: sin JWT sigue siendo 403 (Access va primero; ni la página se ve).
 * El build se hace sin estas variables: se leen al arrancar. Sin red. Requiere `npm run build`.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.env.SMOKE_MAINTENANCE_PORT ?? 3102);
const base = `http://127.0.0.1:${port}`;
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const chunk = readdirSync(join(process.env.SMOKE_SERVER_DIR ?? ".", ".next/static/chunks")).find((f) => f.endsWith(".js"));
if (!chunk) throw new Error("No hay build: correr npm run build");
const paths = ["/", "/curso/claude-code", "/ayuda", "/no-existe", "/robots.txt", "/sitemap.xml", "/icon.svg", `/_next/static/chunks/${chunk}`];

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

const intent = () =>
  fetch(base + "/api/intents", {
    method: "POST",
    headers: { origin: base, "content-type": "application/json", "idempotency-key": "smoke-maint-000000000" },
    body: JSON.stringify({ purpose: "waitlist_course", email: "smoke@example.test", marketing: false, notice_version: "x" }),
  });

async function maintenanceRound() {
  const { proc, log } = start({ APP_ENV: "local", MAINTENANCE_MODE: "true" });
  try {
    await waitReady(log);
    for (const path of paths) {
      const res = await fetch(base + path, { redirect: "manual" });
      const body = await res.text();
      const ok =
        res.status === 503 &&
        res.headers.get("cache-control") === "no-store" &&
        res.headers.get("retry-after") === "600" &&
        (res.headers.get("x-robots-tag") ?? "").includes("noindex") &&
        body.includes("Estamos haciendo un mantenimiento.") &&
        !/<form|<script/i.test(body);
      report(ok, `[mantenimiento] GET ${path} -> ${res.status}, esperado 503 con página neutra`);
    }
    const api = await intent();
    const json = await api.json().catch(() => null); // un cuerpo que no es JSON cuenta como falla en la línea siguiente
    report(api.status === 503 && json?.error === "maintenance", `[mantenimiento] POST /api/intents -> ${api.status}, esperado 503 JSON`);
  } finally {
    await stop(proc);
  }
}

async function accessFirstRound() {
  const { proc, log } = start({
    APP_ENV: "staging",
    MAINTENANCE_MODE: "true",
    ACCESS_ENFORCED: "true",
    ACCESS_TEAM_DOMAIN: "https://equipo-prueba.cloudflareaccess.com",
    ACCESS_AUD: "a".repeat(64),
  });
  try {
    await waitReady(log);
    for (const path of ["/", "/curso/claude-code"]) {
      const res = await fetch(base + path, { redirect: "manual" });
      const body = await res.text();
      report(res.status === 403 && !body.includes("mantenimiento"), `[staging + mantenimiento] GET ${path} sin JWT -> ${res.status}, esperado 403`);
    }
  } finally {
    await stop(proc);
  }
}

try {
  await maintenanceRound();
  await accessFirstRound();
} catch (err) {
  failed++;
  console.error(err instanceof Error ? err.message : err);
}
console.log(failed === 0 ? "Smoke de mantenimiento: OK, servidor detenido" : `Smoke de mantenimiento: ${failed} fallo(s)`);
process.exit(failed === 0 ? 0 : 1);
