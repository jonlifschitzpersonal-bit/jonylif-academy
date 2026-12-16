/**
 * Migrador SQL mínimo (DEV-08). Aplica db/migrations/*.sql en orden, cada archivo en su propia transacción,
 * con lock de sesión y checksum: una migración ya aplicada no puede cambiar. No hay "down" ni reset aquí.
 * Guarda: por defecto solo se migra una base local desechable (ADR-0010). Staging (DEV-15, A3, aprobado por el
 * propietario el 2026-12-16) se pide explícitamente con `target: "staging"`: solo un host de Supabase y con TLS
 * verificado contra su certificado raíz (`caFile`). Producción (DEV-16 etapa 3, aprobada por el propietario el
 * 2026-12-16) pide además `confirmRef`: la referencia del proyecto escrita a mano, que tiene que coincidir con la de
 * la URL. Así una URL equivocada (por ejemplo la de staging) no migra la base que no es.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import pg from "pg";

export const MIGRATION_FILE_RE = /^(\d{4})_[a-z0-9_]+\.sql$/;
const LOCK_ID = 7_401_202_612; // número fijo para pg_advisory_lock

export type Migration = { version: string; name: string; sql: string; checksum: string };

export function loadMigrations(dir: string): Migration[] {
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const seen = new Set<string>();
  return files.map((name) => {
    const m = MIGRATION_FILE_RE.exec(name);
    if (!m) throw new Error(`Nombre de migración inválido: ${name}`);
    const version = m[1]!;
    if (seen.has(version)) throw new Error(`Versión de migración repetida: ${version}`);
    seen.add(version);
    const sql = readFileSync(join(dir, name), "utf8").replace(/\r\n/g, "\n");
    return { version, name, sql, checksum: createHash("sha256").update(sql).digest("hex") };
  });
}

export type MigrateTarget = "local" | "staging" | "production";
export type MigrateOptions = { target?: MigrateTarget; caFile?: string | undefined; confirmRef?: string | undefined };

/**
 * Staging: host de Supabase (`*.supabase.com`, `*.supabase.co`) y certificado raíz en una ruta absoluta.
 * Lanza sin incluir credenciales en el mensaje.
 */
export function assertStagingDatabase(url: string, caFile: string | undefined, label = "staging"): void {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("URL de base de datos inválida");
  }
  if (!/\.supabase\.(com|co)$/.test(host)) {
    throw new Error(`Migración de ${label} rechazada: el host "${host}" no es de Supabase`);
  }
  if (!caFile || !isAbsolute(caFile)) {
    throw new Error(`Migración de ${label} rechazada: falta el certificado raíz (ruta absoluta en MIGRATION_CA_FILE)`);
  }
}

/** Referencia del proyecto Supabase: usuario `postgres.<ref>` del pooler o host `db.<ref>.supabase.co`. */
export function supabaseProjectRef(url: string): string | undefined {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return undefined;
  }
  const fromUser = /^[a-z_]+\.([a-z0-9]{20})$/.exec(decodeURIComponent(u.username));
  if (fromUser) return fromUser[1];
  return /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(u.hostname)?.[1];
}

/**
 * Producción: lo mismo que staging y, además, `confirmRef` igual a la referencia del proyecto de la URL.
 * Lanza sin incluir credenciales en el mensaje.
 */
export function assertProductionDatabase(url: string, caFile: string | undefined, confirmRef: string | undefined): void {
  assertStagingDatabase(url, caFile, "producción");
  const ref = supabaseProjectRef(url);
  if (!ref) throw new Error("Migración de producción rechazada: la URL no dice de qué proyecto es");
  if (!confirmRef || confirmRef !== ref) {
    throw new Error("Migración de producción rechazada: MIGRATION_CONFIRM_REF no coincide con el proyecto de la URL");
  }
}

/** Solo bases locales: localhost, 127.0.0.1 o ::1. Lanza sin incluir credenciales en el mensaje. */
export function assertLocalDatabase(url: string): void {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("URL de base de datos inválida");
  }
  if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(host)) {
    throw new Error(`Migración rechazada: el host "${host}" no es local (DEV-08 solo migra bases locales desechables)`);
  }
}

export async function migrate(
  url: string,
  dir: string,
  opts: MigrateOptions = {},
): Promise<{ applied: string[]; skipped: string[] }> {
  const target = opts.target ?? "local";
  if (target === "staging") assertStagingDatabase(url, opts.caFile);
  else if (target === "production") assertProductionDatabase(url, opts.caFile, opts.confirmRef);
  else assertLocalDatabase(url);
  const migrations = loadMigrations(dir);
  const client = new pg.Client({
    connectionString: url,
    ...(target !== "local" ? { ssl: { rejectUnauthorized: true, ca: readFileSync(opts.caFile!, "utf8") } } : {}),
  });
  await client.connect();
  const applied: string[] = [];
  const skipped: string[] = [];
  try {
    await client.query("select pg_advisory_lock($1)", [LOCK_ID]);
    await client.query(`
      create schema if not exists academy_migrations;
      revoke all on schema academy_migrations from public;
      create table if not exists academy_migrations.applied (
        version text primary key, name text not null, checksum text not null,
        applied_at timestamptz not null default now()
      );`);
    const { rows } = await client.query<{ version: string; checksum: string }>(
      "select version, checksum from academy_migrations.applied",
    );
    const done = new Map(rows.map((r) => [r.version, r.checksum]));
    for (const m of migrations) {
      const prev = done.get(m.version);
      if (prev !== undefined) {
        if (prev !== m.checksum) throw new Error(`La migración ${m.name} cambió después de aplicarse (checksum distinto)`);
        skipped.push(m.name);
        continue;
      }
      await client.query("begin");
      try {
        await client.query(m.sql);
        await client.query("insert into academy_migrations.applied (version, name, checksum) values ($1, $2, $3)", [
          m.version,
          m.name,
          m.checksum,
        ]);
        await client.query("commit");
        applied.push(m.name);
      } catch (e) {
        await client.query("rollback");
        throw new Error(`Falló la migración ${m.name}: ${(e as Error).message}`);
      }
    }
    for (const v of done.keys()) {
      if (!migrations.some((m) => m.version === v)) throw new Error(`La base tiene la migración ${v}, que no existe en el repo`);
    }
  } finally {
    await client.query("select pg_advisory_unlock($1)", [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
  return { applied, skipped };
}
