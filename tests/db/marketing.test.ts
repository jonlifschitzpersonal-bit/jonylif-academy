import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { normalizeEmail } from "@/domain/contacts/email";
import type { RequestablePurpose } from "@/domain/intents/contract";
import type { LinkPurpose } from "@/domain/verification/link";
import { createDb, type Db } from "@/server/db/client";
import { createFakeSender } from "@/server/email/fake";
import { createIntent, type CreateIntentInput, type IntentLimits } from "@/server/intents/create";
import { resendLink } from "@/server/intents/resend";
import { withdrawMarketing } from "@/server/marketing/consent";
import { unsubscribe } from "@/server/marketing/unsubscribe";
import { processOutbox, type WorkerConfig } from "@/server/outbox/worker";
import { confirmToken } from "@/server/verification/confirm";
import type { LinkPolicy } from "@/server/verification/issue";
import { connect, freshDatabase } from "./helpers";

/**
 * DEV-12 contra PostgreSQL 17 real con el rol de aplicación: novedades con confirmación propia, baja idempotente
 * que prevalece, separación de propósitos y carreras. BE-16 y BE-17. Correos con el adaptador fake.
 */
const SECRET = "clave-sintetica-de-pruebas-0123456789abcdef";
const OPEN: IntentLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const KEY = randomBytes(32);
const LINKS: LinkPolicy = { ttlMinutes: 30, cooldownSeconds: 0, outboxKey: KEY, unsubscribeDays: 365 };
const ORIGIN = "https://academia.example";
const CONFIRM_RE = /\/confirmar\?p=([a-z]+)#([A-Za-z0-9_-]{43})/;
const UNSUB_RE = /\/novedades\/baja#([A-Za-z0-9_-]{43})/;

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

type Mail = { to: string; subject: string; text: string; html: string };

describe("novedades: consentimiento separado y baja (DEV-12)", () => {
  let fresh: Awaited<ReturnType<typeof freshDatabase>>;
  let db: Db;
  let su: pg.Client;

  beforeAll(async () => {
    fresh = await freshDatabase();
    db = createDb(fresh.appUrl, { max: 12 });
    su = await connect(fresh.superUrl);
  });
  afterAll(async () => {
    await db.end();
    await su.end();
    await fresh.drop();
  });
  beforeEach(async () => {
    await su.query(`truncate academy.contacts, academy.request_idempotency, academy.rate_limits, academy.consent_events cascade`);
  });

  const create = (i: CreateIntentInput) => createIntent(db, SECRET, OPEN, i, LINKS);
  const confirm = (token: string, purpose: LinkPurpose, marketing: LinkPolicy | null = LINKS) =>
    confirmToken(db, SECRET, 1000, { token, purpose, clientIp: null }, null, marketing);
  const unsub = (token: string, clientIp: string | null = null, limit = 1000) =>
    unsubscribe(db, SECRET, limit, { token, noticeVersion: "v-baja", clientIp });

  async function deliver(over: Partial<WorkerConfig> = {}): Promise<Mail[]> {
    const sender = createFakeSender();
    await processOutbox(db, {
      sender,
      outboxKey: KEY,
      secret: SECRET,
      origin: ORIGIN,
      ttlMinutes: 30,
      sendLimitDay: 1000,
      sendLimitMonth: 1000,
      marketingEnabled: true,
      random: () => 0.5,
      ...over,
    });
    return sender.sent as Mail[];
  }

  function linkIn(mail: Mail): { slug: string; token: string } {
    const m = CONFIRM_RE.exec(mail.text)!;
    return { slug: m[1]!, token: m[2]! };
  }
  const unsubIn = (mail: Mail) => UNSUB_RE.exec(mail.text)![1]!;

  /** Alta del curso con la casilla marcada y confirmación de la dirección. Devuelve el correo de novedades. */
  async function subscribeFlow(email: string): Promise<Mail> {
    await create(input(email, { marketing: true }));
    const [course] = await deliver();
    expect(await confirm(linkIn(course!).token, "waitlist_course")).toMatchObject({ kind: "confirmed" });
    const [news] = await deliver();
    return news!;
  }

  async function pref(email: string) {
    const { rows } = await su.query<{ state: string; notice_version: string | null; evidence: string | null }>(
      `select p.state, p.notice_version, e.choice as evidence
         from academy.marketing_preferences p join academy.contacts c on c.id = p.contact_id
         left join academy.consent_events e on e.id = p.evidence_event_id
        where c.email_key = $1`,
      [email],
    );
    return rows[0] ?? null;
  }

  async function intents(email: string) {
    const { rows } = await su.query<{ purpose: string; status: string }>(
      `select i.purpose, i.status from academy.intents i join academy.contacts c on c.id = i.contact_id
        where c.email_key = $1 order by i.purpose`,
      [email],
    );
    return rows;
  }

  async function marketingHistory(email: string) {
    const { rows } = await su.query<{ choice: string; method: string; notice_version: string }>(
      `select e.choice, e.method, e.notice_version from academy.consent_events e join academy.contacts c on c.id = e.contact_id
        where c.email_key = $1 and e.purpose = 'marketing' order by e.occurred_at, e.choice`,
      [email],
    );
    return rows;
  }

  it("BE-16: el correo de novedades sale recién al confirmar la dirección, aparte, con su enlace y su baja", async () => {
    await create(input("flujo@example.test", { marketing: true }));
    const first = await deliver();
    expect(first).toHaveLength(1);
    expect(first[0]!.subject).toBe("Confirma tu registro en la lista de espera");
    expect(first[0]!.text).not.toMatch(UNSUB_RE);

    // Confirmar el curso no suscribe: solo dispara el correo propio de novedades.
    expect(await confirm(linkIn(first[0]!).token, "waitlist_course")).toMatchObject({ kind: "confirmed" });
    expect(await pref("flujo@example.test")).toMatchObject({ state: "pending", evidence: "requested" });

    const news = await deliver();
    expect(news).toHaveLength(1);
    expect(news[0]!.subject).toBe("Confirma si quieres recibir novedades");
    expect(linkIn(news[0]!).slug).toBe("novedades");
    expect(news[0]!.text).toMatch(UNSUB_RE);
    expect(news[0]!.html).toContain("/novedades/baja#");
    // Sin venta, seguimiento ni imágenes: una finalidad por mensaje.
    expect(news[0]!.html).not.toMatch(/<img|utm_|precio|compra/i);

    expect(await confirm(linkIn(news[0]!).token, "marketing")).toMatchObject({ kind: "confirmed", purpose: "marketing", session: null });
    expect(await pref("flujo@example.test")).toEqual({ state: "opted_in", notice_version: "v-test", evidence: "confirmed" });
    expect(await intents("flujo@example.test")).toEqual([
      { purpose: "marketing", status: "confirmed" },
      { purpose: "waitlist_course", status: "confirmed" },
    ]);
    expect(await marketingHistory("flujo@example.test")).toEqual([
      { choice: "requested", method: "web_form", notice_version: "v-test" },
      { choice: "confirmed", method: "email_link", notice_version: "v-test" },
    ]);
    // Un solo uso.
    expect(await confirm(linkIn(news[0]!).token, "marketing")).toEqual({ kind: "invalid" });
  });

  it("BE-16: sin casilla no hay pedido ni correo de novedades; con novedades apagadas tampoco se emite", async () => {
    await create(input("sin@example.test"));
    const [course] = await deliver();
    await confirm(linkIn(course!).token, "waitlist_course");
    expect(await deliver()).toHaveLength(0);
    expect(await pref("sin@example.test")).toBeNull();

    await create(input("apagado@example.test", { marketing: true }));
    const [c2] = await deliver();
    await confirm(linkIn(c2!).token, "waitlist_course", null);
    expect(await deliver()).toHaveLength(0);
    expect(await pref("apagado@example.test")).toMatchObject({ state: "pending" });
  });

  it("dirección ya probada: el pedido posterior envía la confirmación de novedades enseguida", async () => {
    await create(input("probada@example.test"));
    const [course] = await deliver();
    await confirm(linkIn(course!).token, "waitlist_course");
    await create(input("probada@example.test", { purpose: "roadmap_delivery", marketing: true }));
    const mails = await deliver();
    expect(mails.map((m) => m.subject).sort()).toEqual(["Confirma si quieres recibir novedades", "Confirma tu correo para obtener la guía"]);
  });

  it("propósitos cruzados: un enlace de novedades no confirma el curso ni al revés", async () => {
    const news = await subscribeFlow("cruce@example.test");
    expect(await confirm(linkIn(news).token, "waitlist_course")).toEqual({ kind: "invalid" });
    await create(input("cruce2@example.test"));
    const [course] = await deliver();
    expect(await confirm(linkIn(course!).token, "marketing")).toEqual({ kind: "invalid" });
    expect(await pref("cruce@example.test")).toMatchObject({ state: "pending" });
  });

  it("BE-17: la baja no toca curso ni guía, es idempotente y la credencial queda solo como hash", async () => {
    const news = await subscribeFlow("baja@example.test");
    await confirm(linkIn(news).token, "marketing");
    await create(input("baja@example.test", { purpose: "roadmap_delivery" }));
    const [road] = await deliver();
    await confirm(linkIn(road!).token, "roadmap_delivery");
    const token = unsubIn(news);

    const stored = await su.query(`select token_hash from academy.unsubscribe_credentials`);
    expect(stored.rows.map((r) => (r.token_hash as Buffer).toString("hex"))).toContain(createHash("sha256").update(token).digest("hex"));
    const dump = JSON.stringify((await su.query(`select * from academy.unsubscribe_credentials`)).rows);
    expect(dump).not.toContain(token);

    expect(await unsub(token)).toEqual({ kind: "unsubscribed" });
    expect(await pref("baja@example.test")).toEqual({ state: "opted_out", notice_version: "v-baja", evidence: "withdrawn" });
    expect(await intents("baja@example.test")).toEqual([
      { purpose: "marketing", status: "revoked" },
      { purpose: "roadmap_delivery", status: "confirmed" },
      { purpose: "waitlist_course", status: "confirmed" },
    ]);
    // Idempotente: misma respuesta y ningún evento nuevo.
    expect(await unsub(token)).toEqual({ kind: "unsubscribed" });
    expect(await unsub(token)).toEqual({ kind: "unsubscribed" });
    const history = await marketingHistory("baja@example.test");
    expect(history.map((h) => h.choice)).toEqual(["requested", "confirmed", "withdrawn"]);
    expect(history.at(-1)).toEqual({ choice: "withdrawn", method: "unsubscribe_link", notice_version: "v-baja" });
    // El contacto y sus otros consentimientos siguen ahí: la baja no es un borrado.
    const other = await su.query(`select count(*)::int as n from academy.consent_events where purpose <> 'marketing'`);
    expect(other.rows[0].n).toBe(4);
  });

  it("BE-16: la baja prevalece sobre un enlace pendiente y cancela su correo sin enviar", async () => {
    const news = await subscribeFlow("previa@example.test");
    expect(await unsub(unsubIn(news))).toEqual({ kind: "unsubscribed" });
    // La baja revoca en la base los enlaces de novedades vigentes (no solo los ignora al confirmar).
    const live = await su.query(
      `select count(*)::int as n from academy.verifications v join academy.intents i on i.id = v.intent_id
         join academy.contacts c on c.id = i.contact_id
        where c.email_key = 'previa@example.test' and i.purpose = 'marketing' and v.used_at is null and v.revoked_at is null`,
    );
    expect(live.rows[0].n).toBe(0);
    expect(await confirm(linkIn(news).token, "marketing")).toEqual({ kind: "invalid" });
    expect(await pref("previa@example.test")).toMatchObject({ state: "opted_out" });

    // Correo todavía en el outbox cuando llega la baja: se cancela y nunca sale.
    await create(input("cola@example.test", { marketing: true }));
    const [course] = await deliver();
    await confirm(linkIn(course!).token, "waitlist_course");
    const queued = await su.query<{ payload_encrypted: Buffer; event_key: string }>(
      `select payload_encrypted, event_key from academy.outbox where kind = 'marketing_confirmation' and status = 'pending'`,
    );
    expect(queued.rows).toHaveLength(1);
    const { openPayload } = await import("@/server/outbox/crypto");
    const payload = JSON.parse(openPayload(KEY, queued.rows[0]!.payload_encrypted, queued.rows[0]!.event_key)!) as { u: string };
    expect(await unsub(payload.u)).toEqual({ kind: "unsubscribed" });
    expect(await deliver()).toHaveLength(0);
    const ob = await su.query(
      `select o.status, o.last_error, o.payload_encrypted is null as clean
         from academy.outbox o join academy.intents i on i.id = o.intent_id join academy.contacts c on c.id = i.contact_id
        where o.kind = 'marketing_confirmation' and c.email_key = 'cola@example.test'`,
    );
    expect(ob.rows).toEqual([{ status: "cancelled", last_error: "unsubscribed", clean: true }]);
  });

  it("BE-17: la casilla sin marcar no revoca; la recuperación no re-suscribe; una nueva alta explícita posterior funciona", async () => {
    const first = await subscribeFlow("vuelve@example.test");
    await unsub(unsubIn(first));

    // Recuperación del curso (no hay nada que confirmar) y otra alta sin casilla: la baja sigue.
    const n = normalizeEmail("vuelve@example.test");
    if (!n.ok) throw new Error();
    await resendLink(db, SECRET, OPEN, { purpose: "waitlist_course", emailKey: n.key, idempotencyKey: randomUUID(), clientIp: null }, LINKS);
    await create(input("vuelve@example.test", { purpose: "roadmap_delivery" }));
    const after = await deliver();
    expect(after.map((m) => m.subject)).toEqual(["Confirma tu correo para obtener la guía"]);
    await confirm(linkIn(after[0]!).token, "roadmap_delivery");
    expect(await deliver()).toHaveLength(0);
    expect(await pref("vuelve@example.test")).toMatchObject({ state: "opted_out" });

    // Pedido explícito posterior: sale un correo nuevo, la baja sigue vigente hasta confirmar.
    await create(input("vuelve@example.test", { marketing: true, noticeVersion: "v-nueva" }));
    expect(await pref("vuelve@example.test")).toMatchObject({ state: "opted_out" });
    const again = await deliver();
    expect(again.map((m) => m.subject)).toEqual(["Confirma si quieres recibir novedades"]);
    expect(await confirm(linkIn(first).token, "marketing")).toEqual({ kind: "invalid" });
    expect(await confirm(linkIn(again[0]!).token, "marketing")).toMatchObject({ kind: "confirmed" });
    expect(await pref("vuelve@example.test")).toEqual({ state: "opted_in", notice_version: "v-nueva", evidence: "confirmed" });
    expect((await marketingHistory("vuelve@example.test")).map((h) => h.choice)).toEqual([
      "requested",
      "withdrawn",
      "requested",
      "confirmed",
    ]);
    // Un enlace de baja viejo sigue sirviendo (reutilizable mientras esté vigente).
    expect(await unsub(unsubIn(first))).toEqual({ kind: "unsubscribed" });
    expect(await pref("vuelve@example.test")).toMatchObject({ state: "opted_out" });
  });

  it("baja antes de confirmar (sin suscripción previa): misma respuesta y queda la negativa", async () => {
    const news = await subscribeFlow("nunca@example.test");
    expect(await unsub(unsubIn(news))).toEqual({ kind: "unsubscribed" });
    expect(await pref("nunca@example.test")).toMatchObject({ state: "opted_out" });
    expect((await marketingHistory("nunca@example.test")).map((h) => h.choice)).toEqual(["requested", "withdrawn"]);
  });

  it("credencial inexistente, con otra forma o vencida: inválida; el límite por origen cuenta igual", async () => {
    expect(await unsub(randomBytes(32).toString("base64url"))).toEqual({ kind: "invalid" });
    const news = await subscribeFlow("vence@example.test");
    await su.query(`update academy.unsubscribe_credentials set created_at = now() - interval '2 years', expires_at = now() - interval '1 day'`);
    expect(await unsub(unsubIn(news))).toEqual({ kind: "invalid" });
    expect(await pref("vence@example.test")).toMatchObject({ state: "pending" });

    const results = [];
    for (let i = 0; i < 4; i++) results.push(await unsub(randomBytes(32).toString("base64url"), "203.0.113.9", 3));
    expect(results.slice(0, 3)).toEqual([{ kind: "invalid" }, { kind: "invalid" }, { kind: "invalid" }]);
    expect(results[3]).toMatchObject({ kind: "rate_limited" });
  });

  it("gate: con novedades apagadas en el procesador, su correo se cancela en lugar de salir", async () => {
    await create(input("gate@example.test", { marketing: true }));
    const [course] = await deliver();
    await confirm(linkIn(course!).token, "waitlist_course");
    expect(await deliver({ marketingEnabled: false })).toHaveLength(0);
    const ob = await su.query(`select status, last_error from academy.outbox where kind = 'marketing_confirmation'`);
    expect(ob.rows).toEqual([{ status: "cancelled", last_error: "gate_closed" }]);
  });

  it("no rota ni reenvía: confirmar otra vez la guía no manda un segundo correo de novedades para el mismo pedido", async () => {
    await create(input("una@example.test", { purpose: "roadmap_delivery", marketing: true }));
    const [road] = await deliver();
    await confirm(linkIn(road!).token, "roadmap_delivery");
    expect(await deliver()).toHaveLength(1);
    const n = normalizeEmail("una@example.test");
    if (!n.ok) throw new Error();
    await resendLink(db, SECRET, OPEN, { purpose: "roadmap_delivery", emailKey: n.key, idempotencyKey: randomUUID(), clientIp: null }, LINKS);
    const [again] = await deliver();
    await confirm(linkIn(again!).token, "roadmap_delivery");
    expect(await deliver()).toHaveLength(0);
  });

  it("carrera confirmación/baja: sin interbloqueos y la baja siempre queda como estado final cuando llega después", async () => {
    for (let n = 0; n < 6; n++) {
      const email = `carrera${n}@example.test`;
      const news = await subscribeFlow(email);
      const [c, u] = await Promise.all([confirm(linkIn(news).token, "marketing"), unsub(unsubIn(news))]);
      expect(u).toEqual({ kind: "unsubscribed" });
      expect(["confirmed", "invalid"]).toContain(c.kind);
      // Cualquiera sea el orden, la baja (que terminó) prevalece: o confirmó antes y la baja la revirtió, o la
      // baja revocó el enlace y la confirmación no valió.
      expect(await pref(email)).toMatchObject({ state: "opted_out" });
      const choices = (await marketingHistory(email)).map((h) => h.choice);
      expect(choices.at(-1)).toBe("withdrawn");
    }
  });

  it("historial en orden real: una baja que empezó antes pero esperó a la confirmación queda después (ADR-0017)", async () => {
    // Reproduce sin azar lo que la carrera de arriba produce a veces: la transacción de la baja empieza primero,
    // la confirmación termina en el medio y la baja escribe al final. El historial tiene que mostrar ese orden.
    const email = "orden@example.test";
    const news = await subscribeFlow(email);
    const { rows } = await su.query<{ id: string }>(`select id from academy.contacts where email_key = $1`, [email]);
    const late = await db.connect();
    try {
      await late.query("begin");
      await late.query("select now()"); // fija la hora de inicio de la transacción de la baja
      await new Promise((r) => setTimeout(r, 20));
      expect(await confirm(linkIn(news).token, "marketing")).toMatchObject({ kind: "confirmed" });
      expect(await withdrawMarketing(late, rows[0]!.id, "v-baja")).toBe("withdrawn");
      await late.query("commit");
    } finally {
      late.release();
    }
    expect(await pref(email)).toMatchObject({ state: "opted_out", evidence: "withdrawn" });
    expect((await marketingHistory(email)).map((h) => h.choice)).toEqual(["requested", "confirmed", "withdrawn"]);
  });

  it("carrera alta/recuperación/confirmación del curso: sin interbloqueos (mismo orden de bloqueos)", async () => {
    await create(input("orden@example.test", { marketing: true }));
    const [course] = await deliver();
    const n = normalizeEmail("orden@example.test");
    if (!n.ok) throw new Error();
    const results = await Promise.allSettled([
      confirm(linkIn(course!).token, "waitlist_course"),
      resendLink(db, SECRET, OPEN, { purpose: "waitlist_course", emailKey: n.key, idempotencyKey: randomUUID(), clientIp: null }, LINKS),
      create(input("orden@example.test", { marketing: true })),
    ]);
    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    const mk = await su.query(
      `select count(*)::int as n from academy.verifications v join academy.intents i on i.id = v.intent_id
        where i.purpose = 'marketing' and v.used_at is null and v.revoked_at is null`,
    );
    expect(mk.rows[0].n).toBeLessThanOrEqual(1);
  });
});
