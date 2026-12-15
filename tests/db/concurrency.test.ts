import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, freshDatabase, hash32 } from "./helpers";

const N = 8;

/** N conexiones reales en paralelo: una prueba con mocks no demuestra atomicidad de PostgreSQL. */
async function clients(url: string) {
  return Promise.all(Array.from({ length: N }, () => connect(url)));
}

async function tx<T>(c: pg.Client, fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    const r = await fn();
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

describe("concurrencia con conexiones reales", () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  let cs: pg.Client[];
  beforeAll(async () => {
    db = await freshDatabase();
    cs = await clients(db.appUrl);
  });
  afterAll(async () => {
    await Promise.all(cs.map((c) => c.end()));
    await db.drop();
  });

  it("BE-04 base: solicitudes simultáneas del mismo email y propósito crean un contacto y una intención", async () => {
    const results = await Promise.all(
      cs.map((c) =>
        tx(c, async () => {
          const ct = await c.query(
            `insert into academy.contacts (email, email_key) values ('Carrera@example.test', 'carrera@example.test')
             on conflict (email_key) do update set updated_at = academy.contacts.updated_at returning id`,
          );
          const ins = await c.query(
            `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'roadmap_delivery', 'v1', 'web')
             on conflict (contact_id, purpose) do nothing returning id`,
            [ct.rows[0].id],
          );
          return { contact: ct.rows[0].id as string, created: ins.rowCount === 1 };
        }),
      ),
    );
    expect(new Set(results.map((r) => r.contact)).size).toBe(1);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    const { rows } = await cs[0]!.query(
      `select (select count(*) from academy.contacts where email_key = 'carrera@example.test')::int as contacts,
              (select count(*) from academy.intents i join academy.contacts c on c.id = i.contact_id
                where c.email_key = 'carrera@example.test')::int as intents`,
    );
    expect(rows[0]).toEqual({ contacts: 1, intents: 1 });
  });

  it("reemisiones simultáneas dejan exactamente una verificación vigente (lock de la intención)", async () => {
    const c0 = cs[0]!;
    const ct = await c0.query(`insert into academy.contacts (email, email_key) values ('re@example.test', 're@example.test') returning id`);
    const it0 = await c0.query(
      `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'waitlist_course', 'v1', 'web') returning id`,
      [ct.rows[0].id],
    );
    const intentId = it0.rows[0].id as string;
    await Promise.all(
      cs.map((c) =>
        tx(c, async () => {
          await c.query(`select id from academy.intents where id = $1 for update`, [intentId]);
          await c.query(
            `update academy.verifications set revoked_at = now() where intent_id = $1 and used_at is null and revoked_at is null`,
            [intentId],
          );
          await c.query(
            `insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'waitlist_course', $2, now() + interval '1 hour')`,
            [intentId, hash32()],
          );
        }),
      ),
    );
    const { rows } = await c0.query(
      `select count(*) filter (where used_at is null and revoked_at is null)::int as live, count(*)::int as total
       from academy.verifications where intent_id = $1`,
      [intentId],
    );
    expect(rows[0]).toEqual({ live: 1, total: N });
  });

  it("BE-07 base: consumos simultáneos del mismo token: uno solo gana y hay un solo acceso", async () => {
    const c0 = cs[0]!;
    const ct = await c0.query(`insert into academy.contacts (email, email_key) values ('tk@example.test', 'tk@example.test') returning id`);
    const it0 = await c0.query(
      `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'roadmap_delivery', 'v1', 'web') returning id`,
      [ct.rows[0].id],
    );
    const token = hash32();
    await c0.query(
      `insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'roadmap_delivery', $2, now() + interval '1 hour')`,
      [it0.rows[0].id, token],
    );
    const wins = await Promise.all(
      cs.map((c) =>
        tx(c, async () => {
          const used = await c.query(
            `update academy.verifications set used_at = now()
             where token_hash = $1 and used_at is null and revoked_at is null and expires_at > now() returning intent_id`,
            [token],
          );
          if (used.rowCount !== 1) return false;
          await c.query(`update academy.intents set status = 'confirmed', confirmed_at = now() where id = $1`, [used.rows[0].intent_id]);
          await c.query(`insert into academy.resource_access (intent_id, resource_id, version) values ($1, 'R00', '0.1.0')`, [
            used.rows[0].intent_id,
          ]);
          return true;
        }),
      ),
    );
    expect(wins.filter(Boolean)).toHaveLength(1);
    const { rows } = await c0.query(`select count(*)::int as n from academy.resource_access where intent_id = $1`, [it0.rows[0].id]);
    expect(rows[0].n).toBe(1);
  });

  it("el contador de rate limit es atómico entre conexiones", async () => {
    const bucket = hash32();
    await Promise.all(
      cs.map((c) =>
        c.query(
          `insert into academy.rate_limits (bucket, window_start, count, expires_at)
           values ($1, date_trunc('hour', now()), 1, date_trunc('hour', now()) + interval '2 hours')
           on conflict (bucket, window_start) do update set count = academy.rate_limits.count + 1`,
          [bucket],
        ),
      ),
    );
    const { rows } = await cs[0]!.query(`select sum(count)::int as n from academy.rate_limits where bucket = $1`, [bucket]);
    expect(rows[0].n).toBe(N);
  });
});
