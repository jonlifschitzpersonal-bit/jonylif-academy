/**
 * Base PostgreSQL 17 desechable para las pruebas de integración (DEV-08, ADR-0010).
 * Directorio temporal, puerto libre y contraseñas aleatorias; se borra al terminar. Nunca toca bases remotas.
 * Emula los roles públicos de Supabase (anon, authenticated) para probar que no tienen acceso.
 */
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import type { TestProject } from "vitest/node";
import { migrate } from "../../scripts/lib/migrate.ts";

export type DbInfo = {
  port: number;
  superPassword: string;
  appUser: string;
  appPassword: string;
  reportingUser: string;
  retentionUser: string;
  anonUser: string;
  authUser: string;
  rolePassword: string;
  template: string;
};

declare module "vitest" {
  export interface ProvidedContext {
    db: DbInfo;
  }
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });
}

const secret = () => randomBytes(18).toString("hex");

export default async function setup(project: TestProject) {
  const dir = mkdtempSync(join(tmpdir(), "academy-pg-"));
  const port = await freePort();
  const superPassword = secret();
  const rolePassword = secret();
  const server = new EmbeddedPostgres({
    databaseDir: dir,
    port,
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

  const superUrl = (db: string) => `postgres://postgres:${superPassword}@127.0.0.1:${port}/${db}`;
  const admin = new pg.Client({ connectionString: superUrl("postgres") });
  await admin.connect();
  // Roles como en Supabase: sin login propio; las pruebas entran con usuarios que los heredan.
  await admin.query(`create role anon nologin; create role authenticated nologin;`);
  await admin.query(`create database academy_template`);
  await admin.end();

  const migrations = fileURLToPath(new URL("../../db/migrations", import.meta.url));
  await migrate(superUrl("academy_template"), migrations);

  const roles = new pg.Client({ connectionString: superUrl("postgres") });
  await roles.connect();
  await roles.query(`create role academy_app_test login inherit password '${rolePassword}' in role academy_app`);
  await roles.query(`create role academy_reporting_test login inherit password '${rolePassword}' in role academy_reporting`);
  await roles.query(`create role academy_retention_test login inherit password '${rolePassword}' in role academy_retention`);
  await roles.query(`create role anon_test login inherit password '${rolePassword}' in role anon`);
  await roles.query(`create role authenticated_test login inherit password '${rolePassword}' in role authenticated`);
  await roles.end();

  project.provide("db", {
    port,
    superPassword,
    appUser: "academy_app_test",
    appPassword: rolePassword,
    reportingUser: "academy_reporting_test",
    retentionUser: "academy_retention_test",
    anonUser: "anon_test",
    authUser: "authenticated_test",
    rolePassword,
    template: "academy_template",
  });

  return async () => {
    // Con persistent: false, stop() también borra la carpeta y en Windows puede fallar con EBUSY si el proceso
    // todavía no soltó los archivos. El proceso ya se detuvo: la limpieza sigue abajo con reintentos.
    await server.stop().catch((e: unknown) => {
      if ((e as { code?: string }).code !== "EBUSY") throw e;
    });
    // En Windows el proceso de PostgreSQL puede tardar en soltar los archivos: reintentos ante EBUSY.
    // Es solo limpieza de una carpeta temporal del sistema (las pruebas ya terminaron): si aun así no se puede
    // borrar, se avisa y no se da por fallida la corrida.
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 30, retryDelay: 500 });
    } catch (e) {
      console.warn(`No se pudo borrar la carpeta temporal de PostgreSQL (${(e as { code?: string }).code ?? "error"}): ${dir}`);
    }
  };
}
