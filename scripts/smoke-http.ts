/**
 * Smoke HTTP sobre el build de producción (SET-04).
 * Levanta `next start` en un puerto local, comprueba códigos y cabeceras y detiene el servidor.
 * Requiere `npm run build` previo. Uso: npm run smoke
 */
import { spawn, spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import publicCatalog from "../src/content/catalog.public.json" with { type: "json" };

const port = Number(process.env.SMOKE_PORT ?? 3100);
const base = `http://127.0.0.1:${port}`;
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));

type Check = { path: string; status: number };
const checks: Check[] = [
  { path: "/", status: 200 },
  { path: "/curso/claude-code", status: 200 },
  { path: "/ayuda", status: 200 },
  { path: "/robots.txt", status: 200 },
  { path: "/sitemap.xml", status: 200 },
  { path: "/privacidad", status: 200 }, // v1.1 aprobada (ADR-0026)
  { path: "/terminos", status: 200 }, // v1.1 aprobada (ADR-0026)
  { path: "/no-existe", status: 404 },
  { path: "/recursos", status: 200 }, // R03 1.0.0 aprobado (DEV-17)
  { path: "/recursos/plantilla-agentes", status: 200 },
  { path: "/recursos/roadmap", status: 404 }, // R00 en borrador
  { path: "/recursos/borrador-inexistente", status: 404 },
  { path: "/laboratorio", status: 404 }, // el laboratorio solo existe en next dev
  { path: "/curso/claude-code/lista-de-espera", status: 404 }, // captación apagada por defecto (DEV-09)
  { path: "/curso/claude-code/lista-de-espera?recuperar=1", status: 404 }, // recuperación, idem (DEV-10)
  { path: "/confirmar?p=curso", status: 404 }, // confirmación, idem (DEV-10)
  { path: "/confirmar?p=novedades", status: 404 }, // novedades apagadas por defecto (DEV-12)
  { path: "/novedades/baja", status: 404 }, // baja: sin base de datos configurada no hay nada que dar de baja (DEV-12)
  { path: "/recursos/roadmap/gracias", status: 404 }, // entrega de R00 cerrada: sin aprobación ni almacenamiento (DEV-11)
  { path: "/recursos/roadmap/guia", status: 404 },
  { path: "/recursos/roadmap/descarga", status: 404 },
  { path: "/descargas/kit-sintetico/1.0.0/R90_kit_sintetico_v1.0.0.zip", status: 404 }, // sin aprobación; descargas apagadas (DEV-17)
  // Aprobado, pero con las descargas apagadas por defecto no se entrega nada.
  { path: "/descargas/plantilla-agentes/1.0.0/R03_plantilla_para_crear_agentes_v1.0.0.zip", status: 404 },
  { path: "/descargas/roadmap/1.0.0/roadmap.pdf", status: 404 }, // R00 nunca tiene descarga directa
];


/** `next start` sobre el build, o el artefacto armado (`SMOKE_SERVER_DIR`, DEV-15) con su propio `node server.js`. */
function serverCommand(port: number, env: NodeJS.ProcessEnv) {
  const dir = process.env.SMOKE_SERVER_DIR;
  if (dir) {
    return { args: [join(resolve(dir), "server.js")], env: { ...env, PORT: String(port), HOSTNAME: "127.0.0.1" }, cwd: resolve(dir) };
  }
  return { args: [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], env, cwd: process.cwd() };
}
const cmd = serverCommand(port, { ...process.env, NEXT_TELEMETRY_DISABLED: "1" });
const server = spawn(process.execPath, cmd.args, { stdio: ["ignore", "pipe", "pipe"], env: cmd.env, cwd: cmd.cwd });
let serverLog = "";
server.stdout.on("data", (d) => (serverLog += d));
server.stderr.on("data", (d) => (serverLog += d));

function stop() {
  if (server.exitCode !== null || server.pid === undefined) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"]);
  else server.kill("SIGTERM");
}

async function waitReady(timeoutMs = 30_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    try {
      await fetch(base, { redirect: "manual" });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error(`El servidor no respondió en ${timeoutMs} ms\n${serverLog}`);
}

let failed = 0;
try {
  await waitReady();
  for (const c of checks) {
    const res = await fetch(base + c.path, { redirect: "manual" });
    const robots = res.headers.get("x-robots-tag") ?? "";
    const ok = res.status === c.status && robots.includes("noindex");
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"} GET ${c.path} -> ${res.status} (esperado ${c.status}), x-robots-tag="${robots}"`);
  }
  // Una ficha inexistente da 404 sin armar ninguna ficha. Sin recursos publicados es el 404 armado de antemano
  // (`x-nextjs-prerender`); con alguno, Next lo arma al pedirlo (ADR-0022 §3). Salir de este último colgaba WebKit
  // (defecto D1 de DEV-17): lo cuida la prueba de 404 de tests/e2e/prod/seo.spec.ts, también en WebKit.
  {
    const res = await fetch(base + "/recursos/borrador-inexistente", { redirect: "manual" });
    const marks = (res.headers.get("x-nextjs-prerender") ?? "").split(",").map((v) => v.trim());
    const prerendered = marks.includes("1");
    const ok = res.status === 404 && (prerendered || publicCatalog.resources.length > 0);
    if (!ok) failed++;
    console.log(`${ok ? "PASS" : "FAIL"} 404 de una ficha inexistente (${res.status}, armado de antemano: ${prerendered ? "sí" : "no"})`);
  }
  // Captación y analítica apagadas: las API no aceptan nada aunque los pedidos vengan bien formados (DEV-09/10).
  const posts: { path: string; headers: Record<string, string>; body: unknown }[] = [
    {
      path: "/api/intents",
      headers: { "idempotency-key": "smoke-0000000000000000" },
      body: { purpose: "waitlist_course", email: "smoke@example.test", marketing: false, notice_version: "x" },
    },
    {
      path: "/api/intents/resend",
      headers: { "idempotency-key": "smoke-0000000000000001" },
      body: { purpose: "waitlist_course", email: "smoke@example.test" },
    },
    { path: "/api/confirm", headers: {}, body: { token: "A".repeat(43), purpose: "waitlist_course" } },
    { path: "/api/preferences", headers: {}, body: { token: "A".repeat(43), action: "unsubscribe" } },
    // Analítica apagada por defecto (DEV-13): ni un evento válido se registra.
    { path: "/api/events", headers: {}, body: { v: 1, name: "home_view", page: "home" } },
  ];
  for (const p of posts) {
    const api = await fetch(base + p.path, {
      method: "POST",
      headers: { origin: base, "content-type": "application/json", ...p.headers },
      body: JSON.stringify(p.body),
    });
    const apiOk = api.status === 503 && api.headers.get("cache-control") === "no-store";
    if (!apiOk) failed++;
    console.log(`${apiOk ? "PASS" : "FAIL"} POST ${p.path} -> ${api.status} (esperado 503, no-store)`);
  }
} catch (err) {
  failed++;
  console.error(err instanceof Error ? err.message : err);
} finally {
  stop();
}
console.log(failed === 0 ? "Smoke HTTP: OK, servidor detenido" : `Smoke HTTP: ${failed} fallo(s), servidor detenido`);
process.exit(failed === 0 ? 0 : 1);
