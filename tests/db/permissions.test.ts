import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, freshDatabase, hash32, sqlState } from "./helpers";

const TABLES = [
  "contacts",
  "intents",
  "verifications",
  "consent_events",
  "marketing_preferences",
  "resource_access",
  "access_sessions",
  "outbox",
  "request_idempotency",
  "rate_limits",
  "unsubscribe_credentials",
  "analytics_events",
  "analytics_daily",
  "intent_attribution",
];

// BE-02: roles públicos sin acceso; el rol de aplicación solo con los permisos necesarios.
describe("BE-02 · roles y permisos", () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  let su: pg.Client;
  let app: pg.Client;
  beforeAll(async () => {
    db = await freshDatabase();
    su = await connect(db.superUrl);
    app = await connect(db.appUrl);
  });
  afterAll(async () => {
    await app.end();
    await su.end();
    await db.drop();
  });

  it.each([
    ["anon", () => db.anonUrl],
    ["authenticated", () => db.authUrl],
  ])("%s no puede leer, escribir ni ver tablas de captación", async (_role, url) => {
    const c = await connect(url());
    try {
      for (const t of TABLES) {
        expect(await sqlState(c.query(`select 1 from academy.${t} limit 1`))).toBe("42501");
      }
      expect(await sqlState(c.query(`insert into academy.contacts (email, email_key) values ('x@example.test','x@example.test')`))).toBe("42501");
      expect(await sqlState(c.query(`select 1 from academy_migrations.applied`))).toBe("42501");
      expect(await sqlState(c.query(`create table academy.intrusa (id int)`))).toBe("42501");
    } finally {
      await c.end();
    }
  });

  it("ningún privilegio de tabla para PUBLIC, anon ni authenticated en el esquema", async () => {
    const { rows } = await su.query(
      `select grantee, table_name, privilege_type from information_schema.role_table_grants
       where table_schema in ('academy', 'academy_migrations') and grantee in ('PUBLIC', 'anon', 'authenticated')`,
    );
    expect(rows).toEqual([]);
    const fn = await su.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'academy' and (has_function_privilege('anon', p.oid, 'execute')
         or has_function_privilege('authenticated', p.oid, 'execute'))`,
    );
    expect(fn.rows).toEqual([]);
  });

  it("toda función del esquema fija su search_path (también las que se agreguen después)", async () => {
    const { rows } = await su.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'academy'
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("toda tabla del esquema tiene RLS activa (también las que se agreguen después)", async () => {
    const { rows } = await su.query(
      `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'academy' and c.relkind = 'r' order by 1`,
    );
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("el rol de aplicación no es superusuario, no elude RLS y no es dueño de nada", async () => {
    const { rows } = await su.query(
      `select r.rolsuper, r.rolbypassrls, r.rolcreaterole, r.rolcreatedb,
              (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                where n.nspname = 'academy' and c.relowner = r.oid)::int as owned
       from pg_roles r where r.rolname = 'academy_app'`,
    );
    expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false, rolcreaterole: false, rolcreatedb: false, owned: 0 });
  });

  it("el rol de aplicación puede el flujo normal pero no DDL, borrado ni cambios fuera de lo previsto", async () => {
    const { rows } = await app.query(
      `insert into academy.contacts (email, email_key) values ('Perm@example.test', 'perm@example.test') returning id`,
    );
    const id = rows[0].id as string;
    expect(await sqlState(app.query(`update academy.contacts set name = 'Ana' where id = $1`, [id]))).toBe("ok");
    expect(await sqlState(app.query(`update academy.contacts set email = 'otro@example.test' where id = $1`, [id]))).toBe("42501");
    expect(await sqlState(app.query(`update academy.contacts set email_key = 'otro@example.test' where id = $1`, [id]))).toBe("42501");
    expect(await sqlState(app.query(`delete from academy.contacts where id = $1`, [id]))).toBe("42501");
    expect(await sqlState(app.query(`truncate academy.contacts`))).toBe("42501");
    expect(await sqlState(app.query(`drop table academy.outbox`))).toBe("42501");
    expect(await sqlState(app.query(`create table academy.nueva (id int)`))).toBe("42501");
    expect(await sqlState(app.query(`alter table academy.contacts disable row level security`))).toBe("42501");
    expect(await sqlState(app.query(`select 1 from academy_migrations.applied`))).toBe("42501");
    expect(
      await sqlState(app.query(`insert into academy.rate_limits (bucket, window_start, count, expires_at) values ($1, now(), 1, now() + interval '1 hour')`, [hash32()])),
    ).toBe("ok");
    expect(await sqlState(app.query(`delete from academy.rate_limits where expires_at < now() + interval '2 hours'`))).toBe("ok");
  });

  it("credenciales de baja (DEV-12): el rol de aplicación solo crea y lee; no las cambia ni las borra", async () => {
    const { rows } = await app.query(
      `insert into academy.contacts (email, email_key) values ('u@example.test', 'u@example.test') returning id`,
    );
    const cred = await app.query(
      `insert into academy.unsubscribe_credentials (contact_id, token_hash, expires_at) values ($1, $2, now() + interval '1 day') returning id`,
      [rows[0].id, hash32()],
    );
    const id = cred.rows[0].id as string;
    expect(await sqlState(app.query(`update academy.unsubscribe_credentials set expires_at = now() + interval '9 years' where id = $1`, [id]))).toBe("42501");
    expect(await sqlState(app.query(`update academy.unsubscribe_credentials set contact_id = contact_id where id = $1`, [id]))).toBe("42501");
    expect(await sqlState(app.query(`delete from academy.unsubscribe_credentials where id = $1`, [id]))).toBe("42501");
    expect(
      await sqlState(app.query(`insert into academy.unsubscribe_credentials (contact_id, purpose, token_hash, expires_at) values ($1, 'waitlist_course', $2, now() + interval '1 day')`, [rows[0].id, hash32()])),
    ).toBe("23514");
  });

  it("consent_events es append-only incluso para el rol de aplicación", async () => {
    const { rows } = await app.query(
      `insert into academy.contacts (email, email_key) values ('c@example.test', 'c@example.test') returning id`,
    );
    const ev = await app.query(
      `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
       values ($1, 'marketing', 'requested', 'v1', 'web_form') returning id`,
      [rows[0].id],
    );
    expect(await sqlState(app.query(`update academy.consent_events set choice = 'confirmed' where id = $1`, [ev.rows[0].id]))).toBe("42501");
    expect(await sqlState(app.query(`delete from academy.consent_events where id = $1`, [ev.rows[0].id]))).toBe("42501");
    // Ni siquiera el dueño puede reescribir el historial sin desactivar el trigger.
    expect(await sqlState(su.query(`update academy.consent_events set choice = 'confirmed' where id = $1`, [ev.rows[0].id]))).toBe("P0001");
  });
});
