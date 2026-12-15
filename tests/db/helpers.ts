import { randomBytes } from "node:crypto";
import pg from "pg";
import { inject } from "vitest";

/** Base propia por archivo de pruebas, copiada de la plantilla migrada. */
export async function freshDatabase(opts: { empty?: boolean } = {}) {
  const info = inject("db");
  const name = `t_${randomBytes(6).toString("hex")}`;
  const url = (user: string, password: string, db = name) =>
    `postgres://${user}:${password}@127.0.0.1:${info.port}/${db}`;
  const admin = new pg.Client({ connectionString: url("postgres", info.superPassword, "postgres") });
  await admin.connect();
  await admin.query(opts.empty ? `create database ${name}` : `create database ${name} template ${info.template}`);
  await admin.end();
  return {
    name,
    superUrl: url("postgres", info.superPassword),
    appUrl: url(info.appUser, info.appPassword),
    reportingUrl: url(info.reportingUser, info.rolePassword),
    retentionUrl: url(info.retentionUser, info.rolePassword),
    anonUrl: url(info.anonUser, info.rolePassword),
    authUrl: url(info.authUser, info.rolePassword),
    async drop() {
      const c = new pg.Client({ connectionString: url("postgres", info.superPassword, "postgres") });
      await c.connect();
      await c.query(`drop database if exists ${name} with (force)`);
      await c.end();
    },
  };
}

export async function connect(url: string) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  return c;
}

/** Hash de 32 bytes sintético (las tablas solo guardan hashes de tokens y buckets). */
export const hash32 = () => randomBytes(32);

/** Código SQLSTATE de un error de pg. */
export async function sqlState(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? "unknown";
  }
  return "ok";
}
