import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, withTransaction, type Db } from "@/server/db/client";
import { connect, freshDatabase, hash32, sqlState } from "./helpers";

let seq = 0;
const email = () => `persona${++seq}@example.test`;

describe("invariantes del modelo (rol de aplicación)", () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  let app: pg.Client;
  beforeAll(async () => {
    db = await freshDatabase();
    app = await connect(db.appUrl);
  });
  afterAll(async () => {
    await app.end();
    await db.drop();
  });

  const contact = async () => {
    const e = email();
    const { rows } = await app.query(`insert into academy.contacts (email, email_key) values ($1, $1) returning id`, [e]);
    return rows[0].id as string;
  };
  const intent = async (contactId: string, purpose: string, status = "accepted_pending") => {
    const { rows } = await app.query(
      `insert into academy.intents (contact_id, purpose, status, notice_version, origin, confirmed_at)
       values ($1, $2, $3, 'v1', 'web', case when $3 = 'confirmed' then now() end) returning id`,
      [contactId, purpose, status],
    );
    return rows[0].id as string;
  };
  const verification = (intentId: string, purpose: string, extra = "") =>
    app.query(
      `insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, $2, $3, now() + interval '1 hour') ${extra}`,
      [intentId, purpose, hash32()],
    );

  it("contactos: email_key en minúsculas, único; el email no es la clave", async () => {
    expect(await sqlState(app.query(`insert into academy.contacts (email, email_key) values ('A@example.test', 'A@example.test')`))).toBe("23514");
    await app.query(`insert into academy.contacts (email, email_key) values ('Dup@example.test', 'dup@example.test')`);
    expect(await sqlState(app.query(`insert into academy.contacts (email, email_key) values ('DUP@example.test', 'dup@example.test')`))).toBe("23505");
    expect(await sqlState(app.query(`insert into academy.contacts (email, email_key, name) values ('n@example.test', 'n@example.test', '')`))).toBe("23514");
  });

  it("BE-05 base: el mismo contacto tiene propósitos independientes, uno por propósito", async () => {
    const c = await contact();
    await intent(c, "waitlist_course");
    await intent(c, "roadmap_delivery");
    expect(await sqlState(intent(c, "waitlist_course"))).toBe("23505");
    expect(await sqlState(intent(c, "compra"))).toBe("23514");
    const prefs = await app.query(`select count(*)::int as n from academy.marketing_preferences where contact_id = $1`, [c]);
    expect(prefs.rows[0].n).toBe(0);
  });

  it("intención confirmada exige fecha de confirmación y viceversa", async () => {
    const c = await contact();
    expect(
      await sqlState(app.query(`insert into academy.intents (contact_id, purpose, status, notice_version, origin) values ($1, 'marketing', 'confirmed', 'v1', 'web')`, [c])),
    ).toBe("23514");
    expect(
      await sqlState(app.query(`insert into academy.intents (contact_id, purpose, notice_version, origin, confirmed_at) values ($1, 'marketing', 'v1', 'web', now())`, [c])),
    ).toBe("23514");
    expect(await sqlState(app.query(`insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'marketing', 'v1', 'otro')`, [c]))).toBe("23514");
  });

  it("verificación: propósito igual al de la intención, una vigente por intención, solo hash de 32 bytes", async () => {
    const c = await contact();
    const i = await intent(c, "roadmap_delivery");
    expect(await sqlState(verification(i, "waitlist_course"))).toBe("23503");
    const first = await verification(i, "roadmap_delivery", "returning id");
    expect(await sqlState(verification(i, "roadmap_delivery"))).toBe("23505");
    await app.query(`update academy.verifications set revoked_at = now() where id = $1`, [first.rows[0].id]);
    expect(await sqlState(verification(i, "roadmap_delivery"))).toBe("ok");
    expect(
      await sqlState(app.query(`insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'roadmap_delivery', $2, now() + interval '1 hour')`, [i, Buffer.alloc(16)])),
    ).toBe("23514");
    expect(
      await sqlState(app.query(`insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'roadmap_delivery', $2, now() - interval '1 second')`, [i, hash32()])),
    ).toBe("23514");
  });

  it("una verificación no puede quedar usada y revocada a la vez", async () => {
    const i = await intent(await contact(), "waitlist_course");
    const v = await verification(i, "waitlist_course", "returning id");
    await app.query(`update academy.verifications set used_at = now() where id = $1`, [v.rows[0].id]);
    expect(await sqlState(app.query(`update academy.verifications set revoked_at = now() where id = $1`, [v.rows[0].id]))).toBe("23514");
    expect(await sqlState(app.query(`update academy.verifications set intent_id = intent_id where id = $1`, [v.rows[0].id]))).toBe("42501");
  });

  it("acceso a recurso: solo con intención roadmap_delivery confirmada, una vez por versión", async () => {
    const c = await contact();
    const pending = await intent(c, "roadmap_delivery");
    const grant = (i: string, v = "0.1.0") =>
      app.query(`insert into academy.resource_access (intent_id, resource_id, version) values ($1, 'R00', $2) returning id`, [i, v]);
    expect(await sqlState(grant(pending))).toBe("P0001");
    const course = await intent(await contact(), "waitlist_course", "confirmed");
    expect(await sqlState(grant(course))).toBe("23503");
    const ok = await intent(await contact(), "roadmap_delivery", "confirmed");
    expect(await sqlState(grant(ok))).toBe("ok");
    expect(await sqlState(grant(ok))).toBe("23505");
    expect(await sqlState(grant(ok, "../0.2"))).toBe("23514");
    expect(await sqlState(app.query(`insert into academy.resource_access (intent_id, resource_id, version) values ($1, 'roadmap', '1')`, [ok]))).toBe("23514");
  });

  it("outbox: clave de envío única y sin payload sensible en estado terminal", async () => {
    const i = await intent(await contact(), "roadmap_delivery");
    const ins = (key: string, status = "pending", payload: Buffer | null = Buffer.from("cifrado")) =>
      app.query(
        `insert into academy.outbox (event_key, kind, intent_id, status, payload_encrypted, lease_until)
         values ($1, 'verification_email', $2, $3, $4, case when $3 = 'processing' then now() + interval '1 minute' end) returning id`,
        [key, i, status, payload],
      );
    const row = await ins("verif:clave-0001");
    expect(await sqlState(ins("verif:clave-0001"))).toBe("23505");
    expect(await sqlState(ins("verif:clave-0002", "sent"))).toBe("23514");
    expect(await sqlState(app.query(`update academy.outbox set status = 'sent' where id = $1`, [row.rows[0].id]))).toBe("23514");
    expect(await sqlState(app.query(`update academy.outbox set status = 'sent', payload_encrypted = null where id = $1`, [row.rows[0].id]))).toBe("ok");
    expect(await sqlState(app.query(`update academy.outbox set status = 'processing', lease_until = null where id = $1`, [row.rows[0].id]))).toBe("23514");
    expect(await sqlState(app.query(`update academy.outbox set last_error = $2 where id = $1`, [row.rows[0].id, "x".repeat(301)]))).toBe("23514");
    expect(await sqlState(app.query(`delete from academy.outbox where id = $1`, [row.rows[0].id]))).toBe("42501");
  });

  it("marketing: estado distinto de not_granted exige evidencia; un alta de curso no crea preferencia", async () => {
    const c = await contact();
    expect(await sqlState(app.query(`insert into academy.marketing_preferences (contact_id, state) values ($1, 'opted_in')`, [c]))).toBe("23514");
    const ev = await app.query(
      `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method) values ($1, 'marketing', 'requested', 'v1', 'web_form') returning id`,
      [c],
    );
    expect(
      await sqlState(app.query(`insert into academy.marketing_preferences (contact_id, state, notice_version, evidence_event_id) values ($1, 'pending', 'v1', $2)`, [c, ev.rows[0].id])),
    ).toBe("ok");
  });
});

// BE-10: una transacción abortada no deja alta ni envío incoherente.
describe("BE-10 · transacción abortada", () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  let pool: Db;
  beforeAll(async () => {
    db = await freshDatabase();
    pool = createDb(db.appUrl, { max: 2 });
  });
  afterAll(async () => {
    await pool.end();
    await db.drop();
  });

  it("si falla el paso del outbox, no quedan contacto, intención ni verificación", async () => {
    await expect(
      withTransaction(pool, async (c) => {
        const ct = await c.query(`insert into academy.contacts (email, email_key) values ('tx@example.test', 'tx@example.test') returning id`);
        const it = await c.query(
          `insert into academy.intents (contact_id, purpose, notice_version, origin) values ($1, 'roadmap_delivery', 'v1', 'web') returning id`,
          [ct.rows[0].id],
        );
        await c.query(
          `insert into academy.verifications (intent_id, purpose, token_hash, expires_at) values ($1, 'roadmap_delivery', $2, now() + interval '1 hour')`,
          [it.rows[0].id, hash32()],
        );
        await c.query(`insert into academy.outbox (event_key, kind, intent_id) values ('corta', 'verification_email', $1)`, [it.rows[0].id]);
      }),
    ).rejects.toMatchObject({ code: "23514" });
    const { rows } = await pool.query(
      `select (select count(*) from academy.contacts)::int as contacts, (select count(*) from academy.intents)::int as intents,
              (select count(*) from academy.verifications)::int as verifications, (select count(*) from academy.outbox)::int as outbox`,
    );
    expect(rows[0]).toEqual({ contacts: 0, intents: 0, verifications: 0, outbox: 0 });
  });

  it("si la base no está disponible, la operación falla (no hay éxito simulado)", async () => {
    const dead = createDb("postgres://academy_app_test:x@127.0.0.1:1/nada", { max: 1 });
    await expect(withTransaction(dead, async () => "ok")).rejects.toThrow();
    await dead.end();
  });
});
