import { randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { normalizeEmail } from "@/domain/contacts/email";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { createDb, type Db } from "@/server/db/client";
import { createIntent, pruneExpired, type CreateIntentInput, type IntentLimits } from "@/server/intents/create";
import type { LinkPolicy } from "@/server/verification/issue";
import { connect, freshDatabase } from "./helpers";

const SECRET = "clave-sintetica-de-pruebas-0123456789abcdef";
const OPEN: IntentLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const LINKS: LinkPolicy = { ttlMinutes: 30, cooldownSeconds: 60, outboxKey: randomBytes(32), unsubscribeDays: 365 };
const create = (db: Db, secret: string, limits: IntentLimits, i: CreateIntentInput) => createIntent(db, secret, limits, i, LINKS);

function input(email: string, over: Partial<CreateIntentInput> = {}): CreateIntentInput {
  const n = normalizeEmail(email);
  if (!n.ok) throw new Error("email de prueba inválido");
  return {
    purpose: "waitlist_course" as RequestablePurpose,
    email: n.email,
    emailKey: n.key,
    marketing: false,
    noticeVersion: "v-test",
    idempotencyKey: randomUUID(),
    clientIp: null,
    ...over,
  };
}

describe("POST /api/intents — alta en PostgreSQL real (DEV-09)", () => {
  let fresh: Awaited<ReturnType<typeof freshDatabase>>;
  let db: Db;
  let su: pg.Client;

  beforeAll(async () => {
    fresh = await freshDatabase();
    db = createDb(fresh.appUrl, { max: 10 });
    su = await connect(fresh.superUrl);
  });
  afterAll(async () => {
    await db.end();
    await su.end();
    await fresh.drop();
  });
  beforeEach(async () => {
    await su.query(
      `truncate academy.contacts, academy.request_idempotency, academy.rate_limits, academy.consent_events cascade`,
    );
  });

  async function counts(emailKey?: string) {
    const { rows } = await su.query(
      `select (select count(*) from academy.contacts where $1::text is null or email_key = $1)::int as contacts,
              (select count(*) from academy.intents i join academy.contacts c on c.id = i.contact_id
                where $1::text is null or c.email_key = $1)::int as intents,
              (select count(*) from academy.consent_events)::int as events,
              (select count(*) from academy.marketing_preferences)::int as prefs,
              (select count(*) from academy.verifications)::int as verifications,
              (select count(*) from academy.outbox)::int as outbox,
              (select count(*) from academy.request_idempotency)::int as keys`,
      [emailKey ?? null],
    );
    return rows[0] as Record<string, number>;
  }

  it("crea contacto, intención pendiente, evidencia del propósito, un enlace y su correo en el outbox; sin marketing", async () => {
    const r = await create(db, SECRET, OPEN, input("  Ana.Perez@Example.TEST "));
    expect(r).toEqual({ kind: "accepted", replay: false });
    // DEV-10: la verificación y el correo se crean en la misma transacción del alta.
    expect(await counts()).toEqual({ contacts: 1, intents: 1, events: 1, prefs: 0, verifications: 1, outbox: 1, keys: 1 });
    const { rows } = await su.query(
      `select c.email, c.email_key, c.name, i.purpose, i.status, i.notice_version, i.origin, i.confirmed_at,
              e.purpose as ev_purpose, e.choice, e.method
         from academy.contacts c join academy.intents i on i.contact_id = c.id
         join academy.consent_events e on e.contact_id = c.id`,
    );
    expect(rows[0]).toEqual({
      email: "Ana.Perez@example.test",
      email_key: "ana.perez@example.test",
      name: null,
      purpose: "waitlist_course",
      status: "accepted_pending",
      notice_version: "v-test",
      origin: "web",
      confirmed_at: null,
      ev_purpose: "waitlist_course",
      choice: "requested",
      method: "web_form",
    });
  });

  it("la clave de idempotencia y los contadores se guardan solo como huellas; el resultado no tiene datos personales", async () => {
    const i = input("huella@example.test");
    await create(db, SECRET, OPEN, i);
    const keys = await su.query(`select key_hash, fingerprint, result from academy.request_idempotency`);
    expect(keys.rows[0].result).toEqual({ status: "accepted_pending" });
    const stored = Buffer.concat([keys.rows[0].key_hash, keys.rows[0].fingerprint]);
    expect(stored.includes(Buffer.from(i.idempotencyKey))).toBe(false);
    const rl = await su.query(`select bucket from academy.rate_limits`);
    expect(rl.rows).toHaveLength(2); // global + correo/propósito (sin proxy no hay origen)
    for (const row of rl.rows) expect((row.bucket as Buffer).includes(Buffer.from("huella"))).toBe(false);
  });

  it("misma clave y mismo contenido (doble clic, reintento): mismo efecto y sin consumir límites", async () => {
    const i = input("doble@example.test");
    expect(await create(db, SECRET, OPEN, i)).toEqual({ kind: "accepted", replay: false });
    expect(await create(db, SECRET, OPEN, i)).toEqual({ kind: "accepted", replay: true });
    expect(await create(db, SECRET, OPEN, { ...i, email: "DOBLE@example.test" })).toEqual({
      kind: "accepted",
      replay: true,
    });
    expect(await counts()).toMatchObject({ contacts: 1, intents: 1, events: 1, keys: 1 });
    const { rows } = await su.query(`select sum(count)::int as n from academy.rate_limits`);
    expect(rows[0].n).toBe(2);
  });

  it("BE-04: misma clave con otro contenido se rechaza (409) sin escribir nada", async () => {
    const i = input("original@example.test");
    await create(db, SECRET, OPEN, i);
    for (const changed of [
      { ...input("otro@example.test"), idempotencyKey: i.idempotencyKey },
      { ...i, marketing: true },
      { ...i, purpose: "roadmap_delivery" as const },
      { ...i, noticeVersion: "v-otra" },
    ]) {
      expect(await create(db, SECRET, OPEN, changed)).toEqual({ kind: "idempotency_conflict" });
    }
    expect(await counts()).toMatchObject({ contacts: 1, intents: 1, events: 1 });
  });

  it("solicitud consciente nueva (otra clave) del mismo correo: respuesta igual, sin duplicar ni cambiar el correo guardado", async () => {
    await create(db, SECRET, OPEN, input("Repite@example.test"));
    const again = await create(db, SECRET, OPEN, input("REPITE@EXAMPLE.TEST"));
    expect(again).toEqual({ kind: "accepted", replay: false });
    expect(await counts("repite@example.test")).toMatchObject({ contacts: 1, intents: 1, events: 1 });
    const { rows } = await su.query(`select email from academy.contacts`);
    expect(rows[0].email).toBe("Repite@example.test");
  });

  it("no se asume equivalencia de alias ni puntos: son contactos distintos", async () => {
    await create(db, SECRET, OPEN, input("ana@example.test"));
    await create(db, SECRET, OPEN, input("ana+curso@example.test"));
    await create(db, SECRET, OPEN, input("a.na@example.test"));
    expect((await counts()).contacts).toBe(3);
  });

  it("BE-05: curso y roadmap son independientes con el mismo correo; ninguno habilita marketing", async () => {
    await create(db, SECRET, OPEN, input("ambos@example.test"));
    await create(db, SECRET, OPEN, input("ambos@example.test", { purpose: "roadmap_delivery" }));
    const { rows } = await su.query(`select purpose, status from academy.intents order by purpose`);
    expect(rows).toEqual([
      { purpose: "roadmap_delivery", status: "accepted_pending" },
      { purpose: "waitlist_course", status: "accepted_pending" },
    ]);
    expect(await counts()).toMatchObject({ contacts: 1, intents: 2, prefs: 0 });
    const ev = await su.query(`select count(*)::int as n from academy.consent_events where purpose = 'marketing'`);
    expect(ev.rows[0].n).toBe(0);
  });

  it("casilla de novedades marcada (DEV-12): evidencia, pedido y preferencia pendientes; sin correo hasta probar la dirección", async () => {
    await create(db, SECRET, OPEN, input("novedades@example.test", { marketing: true }));
    const { rows } = await su.query(
      `select purpose, choice, method, notice_version from academy.consent_events where purpose = 'marketing'`,
    );
    expect(rows).toEqual([{ purpose: "marketing", choice: "requested", method: "web_form", notice_version: "v-test" }]);
    const pref = await su.query(`select state, notice_version from academy.marketing_preferences`);
    expect(pref.rows).toEqual([{ state: "pending", notice_version: "v-test" }]);
    const mk = await su.query(`select status from academy.intents where purpose = 'marketing'`);
    expect(mk.rows).toEqual([{ status: "accepted_pending" }]);
    // Un solo correo: el del curso. El de novedades espera a que la persona confirme su dirección.
    expect(await counts()).toMatchObject({ intents: 2, verifications: 1, outbox: 1 });
    const kinds = await su.query(`select kind from academy.outbox`);
    expect(kinds.rows).toEqual([{ kind: "verification_email" }]);
  });

  it("una baja previa no se reactiva al marcar la casilla, y la casilla sin marcar no revoca un alta", async () => {
    await create(db, SECRET, OPEN, input("baja@example.test"));
    await create(db, SECRET, OPEN, input("alta@example.test"));
    for (const [key, state] of [
      ["baja@example.test", "opted_out"],
      ["alta@example.test", "opted_in"],
    ] as const) {
      const ev = await su.query(
        `insert into academy.consent_events (contact_id, purpose, choice, notice_version, method)
         select id, 'marketing', $2, 'v0', 'email_link' from academy.contacts where email_key = $1 returning id, contact_id`,
        [key, state === "opted_in" ? "confirmed" : "withdrawn"],
      );
      await su.query(
        `insert into academy.marketing_preferences (contact_id, state, notice_version, evidence_event_id) values ($1, $2, 'v0', $3)`,
        [ev.rows[0].contact_id, state, ev.rows[0].id],
      );
    }
    await create(db, SECRET, OPEN, input("baja@example.test", { purpose: "roadmap_delivery", marketing: true }));
    await create(db, SECRET, OPEN, input("alta@example.test", { purpose: "roadmap_delivery", marketing: false }));
    const { rows } = await su.query(
      `select c.email_key, p.state from academy.marketing_preferences p join academy.contacts c on c.id = p.contact_id order by 1`,
    );
    expect(rows).toEqual([
      { email_key: "alta@example.test", state: "opted_in" },
      { email_key: "baja@example.test", state: "opted_out" },
    ]);
  });

  it("BE-04: 8 solicitudes simultáneas con la misma clave → un alta y 7 repeticiones", async () => {
    const i = input("simultanea@example.test");
    const results = await Promise.all(Array.from({ length: 8 }, () => create(db, SECRET, OPEN, i)));
    expect(results.filter((r) => r.kind === "accepted" && !r.replay)).toHaveLength(1);
    expect(results.filter((r) => r.kind === "accepted" && r.replay)).toHaveLength(7);
    expect(await counts()).toMatchObject({ contacts: 1, intents: 1, events: 1, keys: 1 });
  });

  it("BE-04: 8 solicitudes simultáneas con claves distintas y el mismo correo → un contacto y una intención", async () => {
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, n) =>
        create(db, SECRET, OPEN, input(n % 2 ? "Carrera@example.test" : "carrera@EXAMPLE.test")),
      ),
    );
    expect(results.every((r) => r.kind === "accepted")).toBe(true);
    expect(await counts("carrera@example.test")).toMatchObject({ contacts: 1, intents: 1, events: 1 });
  });

  it("límite por correo y propósito: al superarlo responde con espera y no escribe nada", async () => {
    const limits = { ...OPEN, perEmailHour: 3 };
    for (let n = 0; n < 3; n++) {
      expect((await create(db, SECRET, limits, input("limite@example.test"))).kind).toBe("accepted");
    }
    const before = await counts();
    const blocked = input("limite@example.test");
    const r = await create(db, SECRET, limits, blocked);
    expect(r.kind).toBe("rate_limited");
    if (r.kind === "rate_limited") {
      expect(r.retryAfter).toBeGreaterThan(0);
      expect(r.retryAfter).toBeLessThanOrEqual(3600);
    }
    expect(await counts()).toEqual(before); // ni clave de idempotencia ni contador extra
    // Otro propósito u otro correo no comparten el contador.
    expect((await create(db, SECRET, limits, input("limite@example.test", { purpose: "roadmap_delivery" }))).kind).toBe(
      "accepted",
    );
    expect((await create(db, SECRET, limits, input("otro-limite@example.test"))).kind).toBe("accepted");
  });

  it("límite por origen (solo con IP del proxy de confianza) y límite global", async () => {
    const perOrigin = { ...OPEN, perOrigin10min: 2 };
    const ip = "203.0.113.7";
    expect((await create(db, SECRET, perOrigin, input("o1@example.test", { clientIp: ip }))).kind).toBe("accepted");
    expect((await create(db, SECRET, perOrigin, input("o2@example.test", { clientIp: ip }))).kind).toBe("accepted");
    expect((await create(db, SECRET, perOrigin, input("o3@example.test", { clientIp: ip }))).kind).toBe("rate_limited");
    expect((await create(db, SECRET, perOrigin, input("o3@example.test", { clientIp: "203.0.113.8" }))).kind).toBe(
      "accepted",
    );
    const ips = await su.query(`select bucket from academy.rate_limits`);
    for (const row of ips.rows) expect((row.bucket as Buffer).includes(Buffer.from(ip))).toBe(false);

    await su.query(`truncate academy.rate_limits`);
    const global = { ...OPEN, globalDay: 2 };
    await create(db, SECRET, global, input("g1@example.test"));
    await create(db, SECRET, global, input("g2@example.test"));
    const r = await create(db, SECRET, global, input("g3@example.test"));
    expect(r.kind).toBe("rate_limited");
    if (r.kind === "rate_limited") expect(r.retryAfter).toBeLessThanOrEqual(86_400);
  });

  it("abuso simultáneo: 12 altas en paralelo con límite global 5 → exactamente 5 aceptadas", async () => {
    const limits = { ...OPEN, globalDay: 5 };
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, n) => create(db, SECRET, limits, input(`abuso${n}@example.test`))),
    );
    expect(results.filter((r) => r.kind === "accepted")).toHaveLength(5);
    expect(results.filter((r) => r.kind === "rate_limited")).toHaveLength(7);
    expect((await counts()).contacts).toBe(5);
  });

  it("una clave vencida deja de valer: el mismo pedido vuelve a evaluarse", async () => {
    const i = input("vencida@example.test");
    await create(db, SECRET, OPEN, i);
    await su.query(`update academy.request_idempotency set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'`);
    expect(await create(db, SECRET, OPEN, { ...i, marketing: true })).toEqual({ kind: "accepted", replay: false });
    // Se evaluó de nuevo: la intención del curso no se duplica; el pedido de novedades es su propia intención (DEV-12).
    const { rows } = await su.query(`select purpose from academy.intents order by purpose`);
    expect(rows).toEqual([{ purpose: "marketing" }, { purpose: "waitlist_course" }]);
  });

  it("pruneExpired borra contadores y claves vencidas y conserva las vigentes", async () => {
    await create(db, SECRET, OPEN, input("vigente@example.test"));
    await su.query(
      `insert into academy.rate_limits (bucket, window_start, count, expires_at)
       values (decode(repeat('ab', 32), 'hex'), now() - interval '2 days', 3, now() - interval '1 day')`,
    );
    await su.query(
      `insert into academy.request_idempotency (operation, key_hash, fingerprint, created_at, expires_at)
       values ('intents.create', decode(repeat('cd', 32), 'hex'), decode(repeat('ef', 32), 'hex'),
               now() - interval '2 days', now() - interval '1 day')`,
    );
    await pruneExpired(db);
    expect((await su.query(`select count(*)::int as n from academy.rate_limits`)).rows[0].n).toBe(2);
    expect((await su.query(`select count(*)::int as n from academy.request_idempotency`)).rows[0].n).toBe(1);
  });

  it("BE-10: con la base caída, falla (no hay éxito simulado)", async () => {
    const down = createDb("postgres://academy_web:x@127.0.0.1:9/none", { max: 1 });
    await expect(create(down, SECRET, OPEN, input("caida@example.test"))).rejects.toBeTruthy();
    await down.end();
  });
});
