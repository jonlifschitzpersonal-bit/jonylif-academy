import { randomBytes } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decryptBackup, encryptBackup, generateBackupKeys, loadPrivateKey, loadPublicKey } from "../../src/server/backup/crypto.ts";
import {
  exportSnapshot,
  parseSnapshot,
  restoreSnapshot,
  schemaVersion,
  summarize,
  summarizeDatabase,
  type Snapshot,
} from "../../src/server/backup/snapshot.ts";
import { BACKUP_TABLES, EPHEMERAL_TABLES } from "../../src/server/backup/tables.ts";
import { connect, freshDatabase, hash32, sqlState } from "./helpers";

/** DEV-16, RL-02, ADR-0021: rol de copias, exportación cifrada y restauración en base desechable. Datos sintéticos. */
const backupUser = `academy_backup_t${randomBytes(4).toString("hex")}`;
const password = randomBytes(18).toString("hex");

async function seed(c: pg.Client) {
  const one = async (sql: string, params: unknown[] = []) => (await c.query(sql, params)).rows[0]!.id as string;
  const ana = await one(`insert into academy.contacts (email, email_key, name) values ('Ana@example.test', 'ana@example.test', 'Ana') returning id`);
  const beto = await one(`insert into academy.contacts (email, email_key) values ('beto@example.test', 'beto@example.test') returning id`);
  const wait = await one(
    `insert into academy.intents (contact_id, purpose, status, notice_version, origin) values ($1, 'waitlist_course', 'accepted_pending', 'v1', 'web') returning id`,
    [ana],
  );
  const road = await one(
    `insert into academy.intents (contact_id, purpose, status, notice_version, origin, confirmed_at) values ($1, 'roadmap_delivery', 'confirmed', 'v1', 'web', now()) returning id`,
    [ana],
  );
  const mkt = await one(
    `insert into academy.intents (contact_id, purpose, status, notice_version, origin) values ($1, 'marketing', 'revoked', 'v1', 'web') returning id`,
    [beto],
  );
  await c.query(
    `insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'waitlist_course', $2, now() + interval '30 minutes')`,
    [wait, hash32()],
  );
  await c.query(
    `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method) values
       ($1, 'waitlist_course', 'requested', 'v1', 'web_form'), ($2, 'marketing', 'confirmed', 'v1', 'email_link')`,
    [ana, beto],
  );
  const withdrawn = await one(
    `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method) values ($1, 'marketing', 'withdrawn', 'v1', 'unsubscribe_link') returning id`,
    [beto],
  );
  await c.query(
    `insert into academy.marketing_preferences (contact_id, state, notice_version, evidence_event_id) values ($1, 'opted_out', 'v1', $2)`,
    [beto, withdrawn],
  );
  await c.query(`insert into academy.marketing_preferences (contact_id) values ($1)`, [ana]);
  const grant = await one(
    `insert into academy.resource_access (intent_id, resource_id, version) values ($1, 'R00', '1.0.0') returning id`,
    [road],
  );
  // Después del acceso, la intención cambia (caso histórico): la restauración tiene que aceptarlo igual.
  await c.query(`update academy.intents set status = 'revoked', confirmed_at = null where id = $1`, [road]);
  await c.query(
    `insert into academy.access_sessions (grant_id, token_hash, expires_at) values ($1, $2, now() + interval '15 minutes')`,
    [grant, hash32()],
  );
  await c.query(
    `insert into academy.outbox (event_key, kind, intent_id, status, payload_encrypted) values
       ('verif-pendiente-1', 'verification_email', $1, 'pending', $2),
       ('marketing-enviado', 'marketing_confirmation', $3, 'sent', null)`,
    [wait, randomBytes(64), mkt],
  );
  await c.query(
    `insert into academy.unsubscribe_credentials (contact_id, token_hash, expires_at) values ($1, $2, now() + interval '365 days')`,
    [beto, hash32()],
  );
  await c.query(
    `insert into academy.intent_attribution (intent_id, utm_source, utm_medium, utm_campaign) values ($1, 'youtube', 'video', 'lanzamiento')`,
    [wait],
  );
  await c.query(
    `insert into academy.analytics_events (schema_version, event_name, emitter, environment, page_key) values (1, 'home_view', 'client', 'staging', 'home')`,
  );
  await c.query(
    `insert into academy.analytics_daily (day, environment, schema_version, event_name, emitter, events) values
       (current_date - 1, 'staging', 1, 'home_view', 'client', 7), (current_date - 2, 'staging', 1, 'course_view', 'client', 3)`,
  );
  await c.query(
    `insert into academy.rate_limits (bucket, window_start, count, expires_at) values ($1, now(), 1, now() + interval '1 hour')`,
    [hash32()],
  );
}

describe("RL-02 · copias y restauración", () => {
  let source: Awaited<ReturnType<typeof freshDatabase>>;
  let su: pg.Client;
  let bk: pg.Client;
  let snap: Snapshot;
  const keys = generateBackupKeys();

  beforeAll(async () => {
    source = await freshDatabase();
    su = await connect(source.superUrl);
    await su.query(`create role ${backupUser} login inherit password '${password}' in role academy_backup`);
    await seed(su);
    bk = await connect(source.superUrl.replace(/^postgres:\/\/postgres:[^@]+@/, `postgres://${backupUser}:${password}@`));
    snap = await exportSnapshot(bk, "staging", new Date("2026-12-16T03:00:00Z"));
  });
  afterAll(async () => {
    await bk?.end();
    await su?.query(`drop role if exists ${backupUser}`);
    await su?.end();
    await source?.drop();
  });

  it("toda tabla del esquema está clasificada: se copia o es de vida corta", async () => {
    const { rows } = await su.query<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'academy' and c.relkind = 'r'`,
    );
    const classified = [...BACKUP_TABLES.map((t) => t.name), ...EPHEMERAL_TABLES].sort();
    expect(rows.map((r) => r.relname).sort()).toEqual(classified);
  });

  it("el rol de copias lee lo que se copia y nada más; no escribe ni elude RLS", async () => {
    for (const t of BACKUP_TABLES) expect(await sqlState(bk.query(`select 1 from academy.${t.name} limit 1`))).toBe("ok");
    expect(await sqlState(bk.query(`select 1 from academy_migrations.applied limit 1`))).toBe("ok");
    for (const t of EPHEMERAL_TABLES) expect(await sqlState(bk.query(`select 1 from academy.${t} limit 1`))).toBe("42501");
    expect(await sqlState(bk.query(`insert into academy.contacts (email, email_key) values ('x@example.test', 'x@example.test')`))).toBe("42501");
    expect(await sqlState(bk.query(`update academy.contacts set name = 'x'`))).toBe("42501");
    expect(await sqlState(bk.query(`delete from academy.outbox`))).toBe("42501");
    expect(await sqlState(bk.query(`delete from academy_migrations.applied`))).toBe("42501");
    const { rows } = await su.query(
      `select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb, rolcanlogin from pg_roles where rolname = 'academy_backup'`,
    );
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false, rolcanlogin: false });
  });

  it("la copia lleva todas las filas y la versión del esquema", async () => {
    expect(schemaVersion(snap)).toBe(snap.migrations.at(-1)!.version);
    expect(summarize(snap)).toEqual(await summarizeDatabase(su));
    expect(summarize(snap)).toMatchObject({ revokedIntents: 2, optedOut: 1, withdrawnEvents: 1 });
    expect(Object.keys(snap.tables)).not.toContain("rate_limits");
  });

  it("cifrada, descifrada y restaurada en una base vacía: mismos datos, bajas intactas y nada para reenviar", async () => {
    const file = encryptBackup(Buffer.from(JSON.stringify(snap)), loadPublicKey(keys.publicPem), {
      createdAt: snap.createdAt,
      env: "staging",
      schema: schemaVersion(snap),
    });
    expect(file.includes(Buffer.from("ana@example.test"))).toBe(false);
    const back = parseSnapshot(decryptBackup(file, loadPrivateKey(keys.privatePem)).plain);

    const target = await freshDatabase();
    const t = await connect(target.superUrl);
    try {
      const result = await restoreSnapshot(t, back);
      expect(result.outboxCancelled).toBe(1);
      expect(await summarizeDatabase(t)).toEqual(summarize(snap));

      const again = await exportSnapshot(t, "staging", new Date(snap.createdAt));
      for (const tb of BACKUP_TABLES.filter((x) => x.name !== "outbox")) {
        expect(again.tables[tb.name], tb.name).toEqual(snap.tables[tb.name]);
      }
      const { rows } = await t.query(`select event_key, status, payload_encrypted from academy.outbox order by event_key`);
      expect(rows).toEqual([
        { event_key: "marketing-enviado", status: "sent", payload_encrypted: null },
        { event_key: "verif-pendiente-1", status: "cancelled", payload_encrypted: null },
      ]);
      // La secuencia sigue después de lo restaurado y el trigger de accesos quedó activo.
      await t.query(
        `insert into academy.analytics_daily (day, environment, schema_version, event_name, emitter, events) values (current_date, 'staging', 1, 'home_view', 'client', 1)`,
      );
      const trig = await t.query(`select tgenabled from pg_trigger where tgname = 'resource_access_requires_confirmed'`);
      expect(trig.rows[0].tgenabled).toBe("O");
    } finally {
      await t.end();
      await target.drop();
    }
  });

  it("no restaura encima de datos ni sobre otra versión del esquema; si falla no deja nada a medias", async () => {
    const target = await freshDatabase();
    const t = await connect(target.superUrl);
    try {
      await t.query(`insert into academy.contacts (email, email_key) values ('z@example.test', 'z@example.test')`);
      await expect(restoreSnapshot(t, snap)).rejects.toThrow(/no está vacía/);
      expect((await t.query(`select count(*)::int as n from academy.contacts`)).rows[0].n).toBe(1);
      const older = { ...snap, migrations: snap.migrations.slice(0, -1) };
      await expect(restoreSnapshot(t, older)).rejects.toThrow(/mismas migraciones/);
    } finally {
      await t.end();
      await target.drop();
    }
  });
});
