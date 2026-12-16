/**
 * Ensayo de restauración (DEV-16, RL-02, ADR-0021). Solo en la PC del propietario o en CI, nunca sobre una base real:
 *   BACKUP_PRIVATE_KEY_FILE=/ruta/clave.key.pem [BACKUP_KEY_PASSPHRASE=...] npm run db:restore-drill -- <copia.jlab>
 * 1. Abre la copia con la clave privada (verifica autenticidad).
 * 2. Levanta un PostgreSQL 17 desechable (carpeta temporal, puerto libre) y aplica las migraciones del repo hasta
 *    la versión de la copia, comprobando que sean las mismas (checksum).
 * 3. Restaura y controla: cantidades por tabla, bajas y retiros de consentimiento intactos, cola de correos sin
 *    pendientes (nada se reenvía), RLS activa y roles públicos sin permisos.
 * 4. Borra la base. Imprime tiempos y resultados sin datos de personas. Sale con 1 si algún control falla.
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import { decryptBackup, loadPrivateKey } from "../src/server/backup/crypto.ts";
import { parseSnapshot, restoreSnapshot, schemaVersion, summarize, summarizeDatabase } from "../src/server/backup/snapshot.ts";
import { MIGRATION_FILE_RE, migrate } from "./lib/migrate.ts";

const file = process.argv[2];
const keyFile = process.env.BACKUP_PRIVATE_KEY_FILE;
if (!file || !keyFile) {
  console.error("Uso: BACKUP_PRIVATE_KEY_FILE=<clave privada> npm run db:restore-drill -- <copia.jlab>");
  process.exit(2);
}

const t0 = Date.now();
const times: Record<string, number> = {};
const lap = (k: string, since: number) => (times[k] = Date.now() - since);

let opened: ReturnType<typeof decryptBackup>;
let snap: ReturnType<typeof parseSnapshot>;
try {
  const key = loadPrivateKey(readFileSync(keyFile, "utf8"), process.env.BACKUP_KEY_PASSPHRASE || undefined);
  opened = decryptBackup(readFileSync(file), key);
  snap = parseSnapshot(opened.plain);
} catch (e) {
  // Clave equivocada, frase de paso faltante o copia dañada: un mensaje claro, sin datos de la copia.
  console.error(JSON.stringify({ event: "restore_drill.error", reason: (e as Error).message }));
  process.exit(1);
}
const { header } = opened;
const expected = summarize(snap);
lap("decrypt", t0);

const freePort = () =>
  new Promise<number>((res, rej) => {
    const s = createServer();
    s.once("error", rej);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => res(port));
    });
  });

const work = mkdtempSync(join(tmpdir(), "academy-drill-"));
const pgDir = join(work, "pg");
const migDir = join(work, "migrations");
const password = randomBytes(18).toString("hex");
const port = await freePort();
const server = new EmbeddedPostgres({
  databaseDir: pgDir,
  port,
  user: "postgres",
  password,
  authMethod: "scram-sha-256",
  persistent: false,
  initdbFlags: ["--encoding=UTF8", "--no-locale"],
  onLog: () => undefined,
  onError: () => undefined,
});

const checks: { name: string; ok: boolean; detail?: string }[] = [];
let failed = false;
try {
  const t1 = Date.now();
  await server.initialise();
  await server.start();
  const url = (db: string) => `postgres://postgres:${password}@127.0.0.1:${port}/${db}`;
  const admin = new pg.Client({ connectionString: url("postgres") });
  await admin.connect();
  // Como en Supabase: roles públicos sin login, para que las migraciones apliquen sus defensas.
  await admin.query("create role anon nologin; create role authenticated nologin");
  // CREATE DATABASE no puede ir en el mismo pedido que otras sentencias (sería un bloque de transacción).
  await admin.query("create database drill");
  await admin.end();
  lap("postgres", t1);

  // Migraciones del repo hasta la versión de la copia (la restauración vuelve a comparar los checksums).
  const t2 = Date.now();
  const repoMig = fileURLToPath(new URL("../db/migrations", import.meta.url));
  const target = schemaVersion(snap);
  mkdirSync(migDir);
  for (const f of readdirSync(repoMig)) {
    const m = MIGRATION_FILE_RE.exec(f);
    if (m && m[1]! <= target) copyFileSync(join(repoMig, f), join(migDir, f));
  }
  await migrate(url("drill"), migDir);
  lap("migrate", t2);

  const t3 = Date.now();
  const c = new pg.Client({ connectionString: url("drill") });
  await c.connect();
  try {
    const restored = await restoreSnapshot(c, snap);
    lap("restore", t3);

    const t4 = Date.now();
    const got = await summarizeDatabase(c);
    const same = JSON.stringify(got) === JSON.stringify(expected);
    checks.push({ name: "cantidades por tabla, bajas y retiros iguales a la copia", ok: same, ...(same ? {} : { detail: JSON.stringify({ expected, got }) }) });
    const q = async (sql: string) => (await c.query<{ n: number }>(sql)).rows[0]!.n;
    checks.push({
      name: "cola de correos sin pendientes (nada se reenvía)",
      ok: (await q(`select count(*)::int as n from academy.outbox where status in ('pending', 'processing')`)) === 0,
      detail: `cancelados al restaurar: ${restored.outboxCancelled}`,
    });
    checks.push({
      name: "RLS activa en todas las tablas",
      ok: (await q(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace
                    where n.nspname = 'academy' and c.relkind = 'r' and not c.relrowsecurity`)) === 0,
    });
    checks.push({
      name: "roles públicos sin permisos sobre las tablas",
      ok: (await q(`select count(*)::int as n from information_schema.role_table_grants
                    where table_schema = 'academy' and grantee in ('anon', 'authenticated', 'PUBLIC')`)) === 0,
    });
    checks.push({
      name: "el rol de aplicación sigue sin poder borrar contactos",
      ok: (await q(`select (has_table_privilege('academy_app', 'academy.contacts', 'DELETE'))::int as n`)) === 0,
    });
    checks.push({
      name: "trigger de accesos vuelto a activar",
      ok: (await q(`select count(*)::int as n from pg_trigger where tgname = 'resource_access_requires_confirmed' and tgenabled = 'O'`)) === 1,
    });
    lap("checks", t4);
  } finally {
    await c.end();
  }
} catch (e) {
  failed = true;
  console.error(JSON.stringify({ event: "restore_drill.error", reason: (e as Error).message }));
} finally {
  // persistent: false borra la carpeta de datos; en Windows puede tardar en soltarla (EBUSY): se reintenta abajo.
  await server.stop().catch((e: unknown) => console.warn(`stop: ${(e as { code?: string }).code ?? "error"}`));
  try {
    rmSync(work, { recursive: true, force: true, maxRetries: 30, retryDelay: 500 });
  } catch (e) {
    console.warn(`No se pudo borrar la carpeta temporal (${(e as { code?: string }).code ?? "error"}): ${work}`);
  }
}

const ok = !failed && checks.length > 0 && checks.every((c) => c.ok);
console.log(
  JSON.stringify(
    {
      event: "restore_drill.result",
      ok,
      backup: { env: header.env, createdAt: header.createdAt, schema: header.schema, keyId: header.keyId, bytes: readFileSync(file).length },
      rows: Object.values(expected.counts).reduce((a, b) => a + b, 0),
      preserved: { revokedIntents: expected.revokedIntents, optedOut: expected.optedOut, withdrawnEvents: expected.withdrawnEvents },
      ms: { ...times, total: Date.now() - t0 },
      checks,
    },
    null,
    2,
  ),
);
if (!ok) process.exitCode = 1;
