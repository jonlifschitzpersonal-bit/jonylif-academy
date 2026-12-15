/**
 * Servidor E2E de captación (DEV-09/10): PostgreSQL 17 embebido y desechable + `next start` con la captación
 * encendida SOLO para este proceso local (APP_ENV=ci). Lo lanza Playwright como webServer del proyecto
 * «capture». Datos sintéticos; credenciales aleatorias por ejecución; todo vive en test-results/ y se borra
 * al iniciar la siguiente corrida (Playwright termina el árbol de procesos sin dar tiempo a limpiar).
 * Uso: node scripts/e2e-capture-server.ts <puerto>   (requiere `npm run build` previo)
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { migrate } from "./lib/migrate.ts";

const port = Number(process.argv[2] ?? 3120);
// Carpeta propia por servidor (DEV-14): `perf:lab` usa otra para poder correr junto a las E2E.
const root = process.env.E2E_CAPTURE_DIR
  ? `${process.env.E2E_CAPTURE_DIR.replace(/[\\/]?$/, "/")}`
  : fileURLToPath(new URL("../test-results/e2e-capture/", import.meta.url));
rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
mkdirSync(root, { recursive: true });

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port: p } = srv.address() as { port: number };
      srv.close(() => resolve(p));
    });
  });
}

const secret = () => randomBytes(18).toString("hex");
const pgPort = await freePort();
const superPassword = secret();
const appPassword = secret();
const server = new EmbeddedPostgres({
  databaseDir: `${root}pgdata`,
  port: pgPort,
  user: "postgres",
  password: superPassword,
  authMethod: "scram-sha-256",
  persistent: false,
  initdbFlags: ["--encoding=UTF8", "--no-locale"],
  onLog: () => undefined,
  onError: () => undefined,
});
await server.initialise();
await server.start();

const url = (user: string, password: string, db: string) => `postgres://${user}:${password}@127.0.0.1:${pgPort}/${db}`;
const admin = new pg.Client({ connectionString: url("postgres", superPassword, "postgres") });
await admin.connect();
await admin.query(`create database academy`);
await admin.end();
await migrate(url("postgres", superPassword, "academy"), fileURLToPath(new URL("../db/migrations", import.meta.url)));
const roles = new pg.Client({ connectionString: url("postgres", superPassword, "postgres") });
await roles.connect();
await roles.query(`create role academy_e2e login inherit password '${appPassword}' in role academy_app`);
await roles.end();

const origin = `http://127.0.0.1:${port}`;
// Configuración compartida por la app y por el procesador del outbox (scripts/outbox-worker.ts), que las pruebas
// ejecutan como proceso aparte. Correo fake con carpeta de inspección: solo datos sintéticos, en test-results/.
const captureEnv = {
  APP_ENV: "ci",
  APP_ORIGIN: origin,
  CAPTURE_ENABLED: "true",
  // Novedades (DEV-12) encendidas para probar su confirmación y la baja; el procesador también lo lee.
  MARKETING_ENABLED: "true",
  // Analítica (DEV-13) encendida en el servidor. El build es el de siempre (sin eventos del navegador): así se
  // prueba también que el envío desde el navegador depende del build y no de este flag.
  ANALYTICS_ENABLED: "true",
  DATABASE_URL: url("academy_e2e", appPassword, "academy"),
  RATE_LIMIT_SECRET: randomBytes(32).toString("hex"),
  OUTBOX_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  EMAIL_MODE: "fake",
  FAKE_EMAIL_DIR: `${root}mail`,
  // Las pruebas corren en paralelo y comparten la base: topes altos para que no interfieran entre sí.
  RESEND_LIMIT_GLOBAL_DAY: "100000",
  EMAIL_SEND_LIMIT_DAY: "100000",
  EMAIL_SEND_LIMIT_MONTH: "100000",
};

// Solo para que las pruebas inspeccionen la base local desechable y ejecuten el procesador.
writeFileSync(`${root}db.json`, JSON.stringify({ superUrl: url("postgres", superPassword, "academy"), workerEnv: captureEnv }));

const log = createWriteStream(`${root}server.log`);
const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const next = spawn(process.execPath, [nextBin, "start", "-p", String(port), "-H", "127.0.0.1"], {
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: "1",
    ...captureEnv,
    // R00 sigue sin publicar ni entrega aprobada: la captación y la entrega del roadmap deben seguir cerradas
    // aunque el flag y el almacenamiento estén configurados (DEV-11). La carpeta queda vacía: nunca se lee.
    ROADMAP_DELIVERY_ENABLED: "true",
    STORAGE_MODE: "filesystem",
    DELIVERY_FILES_DIR: `${root}entregas-vacia`,
    INTENT_LIMIT_PER_EMAIL_HOUR: "5",
    INTENT_LIMIT_GLOBAL_DAY: "100000",
  },
});
next.stdout.on("data", (d) => {
  log.write(d);
  process.stdout.write(d);
});
next.stderr.on("data", (d) => log.write(d));

async function shutdown() {
  next.kill();
  await server.stop().catch(() => undefined);
  rmSync(`${root}pgdata`, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
next.on("exit", (code) => {
  void server.stop().finally(() => process.exit(code ?? 1));
});
