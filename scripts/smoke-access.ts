/**
 * Smoke de Cloudflare Access en el origen (DEV-15, ADR-0018) sobre el build de producción.
 * Levanta `next start` con APP_ENV=staging y comprueba que TODO responde 403 sin un JWT de Access: páginas, API,
 * archivos estáticos, 404 y metadatos. Después, sin la configuración de Access, que todo responde 503 (falla cerrado).
 * El build se hace sin estas variables: confirma que se leen al arrancar y que un mismo artefacto sirve a cada entorno.
 * Sin red: los casos usados se rechazan antes de pedir las claves del equipo. Requiere `npm run build`.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.env.SMOKE_ACCESS_PORT ?? 3101);
const base = `http://127.0.0.1:${port}`;
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const chunk = readdirSync(join(process.env.SMOKE_SERVER_DIR ?? ".", ".next/static/chunks")).find((f) => f.endsWith(".js"));
if (!chunk) throw new Error("No hay build: correr npm run build");

const ACCESS = {
  ACCESS_ENFORCED: "true",
  ACCESS_TEAM_DOMAIN: "https://equipo-prueba.cloudflareaccess.com",
  ACCESS_AUD: "a".repeat(64),
};
const paths = ["/", "/curso/claude-code", "/ayuda", "/no-existe", "/robots.txt", "/sitemap.xml", "/icon.svg", `/_next/static/chunks/${chunk}`];

/** `next start` sobre el build, o el artefacto armado (`SMOKE_SERVER_DIR`, DEV-15) con su propio `node server.js`. */
function serverCommand(port: number, env: NodeJS.ProcessEnv) {
  const dir = process.env.SMOKE_SERVER_DIR;
  if (dir) {
    return { args: [join(resolve(dir), "server.js")], env: { ...env, PORT: String(port), HOSTNAME: "127.0.0.1" }, cwd: resolve(dir) };
  }
  return { args: [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], env, cwd: process.cwd() };
}

function start(env: Record<string, string>): { proc: ChildProcess; log: () => string } {
  const cmd = serverCommand(port, { ...process.env, NEXT_TELEMETRY_DISABLED: "1", APP_ENV: "staging", ...env });
  const proc = spawn(process.execPath, cmd.args, { stdio: ["ignore", "pipe", "pipe"], env: cmd.env, cwd: cmd.cwd });
  let out = "";
  proc.stdout!.on("data", (d) => (out += d));
  proc.stderr!.on("data", (d) => (out += d));
  return { proc, log: () => out };
}

function stop(proc: ChildProcess) {
  if (proc.exitCode !== null || proc.pid === undefined) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(proc.pid), "/T", "/F"]);
  else proc.kill("SIGTERM");
}

async function waitReady(log: () => string, timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      await fetch(base, { redirect: "manual" });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error(`El servidor no respondió en ${timeoutMs} ms\n${log()}`);
}

let failed = 0;
function report(ok: boolean, line: string) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${line}`);
}

async function round(label: string, env: Record<string, string>, expected: number) {
  const { proc, log } = start(env);
  try {
    await waitReady(log);
    const tokens: [string, Record<string, string>][] = [
      ["sin token", {}],
      ["token mal formado", { "cf-access-jwt-assertion": "a.b.c" }],
      ["alg none", { "cf-access-jwt-assertion": `${b64({ alg: "none" })}.${b64({ aud: ["x"] })}.x` }],
    ];
    for (const path of paths) {
      for (const [name, headers] of tokens) {
        const res = await fetch(base + path, { headers, redirect: "manual" });
        const body = await res.text();
        const ok = res.status === expected && res.headers.get("cache-control") === "no-store" && !body.includes("<html");
        report(ok, `[${label}] GET ${path} (${name}) -> ${res.status}, esperado ${expected}`);
      }
    }
    const api = await fetch(base + "/api/intents", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", "idempotency-key": "smoke-access-00000000" },
      body: JSON.stringify({ purpose: "waitlist_course", email: "smoke@example.test", marketing: false, notice_version: "x" }),
    });
    report(api.status === expected, `[${label}] POST /api/intents -> ${api.status}, esperado ${expected}`);
  } finally {
    // Esperar a que el proceso termine de verdad: la ronda siguiente usa el mismo puerto, y si el servidor anterior
    // sigue vivo responde él y se corta a mitad de la prueba («fetch failed», release 9d7f77f4e674).
    const exited = proc.exitCode !== null ? Promise.resolve() : new Promise((r) => proc.once("exit", r));
    stop(proc);
    await Promise.race([exited, new Promise((r) => setTimeout(r, 10_000))]);
    await new Promise((r) => setTimeout(r, 200));
  }
}

function b64(o: object) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}

try {
  await round("staging con Access", ACCESS, 403);
  await round("staging sin configuración", {}, 503);
} catch (err) {
  failed++;
  console.error(err instanceof Error ? err.message : err);
}
console.log(failed === 0 ? "Smoke de Access: OK, servidor detenido" : `Smoke de Access: ${failed} fallo(s)`);
process.exit(failed === 0 ? 0 : 1);
