import { randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { normalizeEmail } from "@/domain/contacts/email";
import type { RequestablePurpose } from "@/domain/intents/contract";
import { createDb, type Db } from "@/server/db/client";
import { createFakeSender, type FakeScenario } from "@/server/email/fake";
import { createIntent, type CreateIntentInput, type IntentLimits } from "@/server/intents/create";
import { fingerprint } from "@/server/intents/keys";
import { resendLink, type ResendLimits } from "@/server/intents/resend";
import { openPayload } from "@/server/outbox/crypto";
import { processOutbox, type WorkerConfig } from "@/server/outbox/worker";
import { confirmToken } from "@/server/verification/confirm";
import type { LinkPolicy } from "@/server/verification/issue";
import { connect, freshDatabase } from "./helpers";

/**
 * DEV-10 contra PostgreSQL 17 real con el rol de aplicación (privilegios mínimos). BE-06 a BE-12.
 * El «reloj» se controla moviendo fechas con el superusuario; los correos los recibe el adaptador fake.
 */
const SECRET = "clave-sintetica-de-pruebas-0123456789abcdef";
const OPEN: IntentLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const OPEN_RESEND: ResendLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const KEY = randomBytes(32);
const LINKS: LinkPolicy = { ttlMinutes: 30, cooldownSeconds: 60, outboxKey: KEY, unsubscribeDays: 365 };
const ORIGIN = "https://academia.example";
const TOKEN_IN_TEXT = /#([A-Za-z0-9_-]{43})/;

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

describe("verificación, recuperación y outbox en PostgreSQL real (DEV-10)", () => {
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
    await su.query(`truncate academy.contacts, academy.request_idempotency, academy.rate_limits, academy.consent_events cascade`);
  });

  const create = (i: CreateIntentInput) => createIntent(db, SECRET, OPEN, i, LINKS);
  const resend = (email: string, purpose: RequestablePurpose = "waitlist_course", limits = OPEN_RESEND, clientIp: string | null = null) => {
    const n = normalizeEmail(email);
    if (!n.ok) throw new Error("email inválido");
    return resendLink(db, SECRET, limits, { purpose, emailKey: n.key, idempotencyKey: randomUUID(), clientIp }, LINKS);
  };
  const confirm = (token: string, purpose: RequestablePurpose = "waitlist_course") =>
    confirmToken(db, SECRET, 1000, { token, purpose, clientIp: null });

  function worker(over: Partial<WorkerConfig> & { scenarios?: FakeScenario[] } = {}) {
    const { scenarios, ...rest } = over;
    const sender = createFakeSender({ scenarios: scenarios ?? [] });
    const cfg: WorkerConfig = {
      sender,
      outboxKey: KEY,
      secret: SECRET,
      origin: ORIGIN,
      ttlMinutes: 30,
      sendLimitDay: 1000,
      sendLimitMonth: 1000,
      marketingEnabled: true,
      random: () => 0.5,
      ...rest,
    };
    return { run: (batch?: number) => processOutbox(db, cfg, batch), sender };
  }

  /** Token del último correo enviado por el fake (como lo leería la persona en su buzón). */
  function tokenFrom(sender: ReturnType<typeof createFakeSender>): string {
    return TOKEN_IN_TEXT.exec(sender.sent.at(-1)!.text)![1]!;
  }

  /** Alta + envío: devuelve el token que recibe la persona. */
  async function requestAndDeliver(email: string, purpose: RequestablePurpose = "waitlist_course") {
    await create(input(email, { purpose }));
    const w = worker();
    await w.run();
    return tokenFrom(w.sender);
  }

  async function count(sql: string): Promise<number> {
    return (await su.query<{ n: number }>(`select (${sql})::int as n`)).rows[0]!.n;
  }

  async function outboxRows() {
    return (
      await su.query<{ status: string; attempts: number; payload: boolean; last_error: string | null; provider_message_id: string | null }>(
        `select status, attempts, payload_encrypted is not null as payload, last_error, provider_message_id
           from academy.outbox order by created_at`,
      )
    ).rows;
  }

  async function intentState(email: string, purpose = "waitlist_course") {
    const { rows } = await su.query(
      `select i.status, i.confirmed_at is not null as confirmed_at,
              (select count(*) from academy.consent_events e
                where e.contact_id = c.id and e.purpose = $2 and e.choice = 'confirmed')::int as confirmed_events,
              (select count(*) from academy.consent_events e where e.contact_id = c.id and e.purpose = 'marketing')::int as marketing_events,
              (select count(*) from academy.marketing_preferences p where p.contact_id = c.id)::int as prefs
         from academy.intents i join academy.contacts c on c.id = i.contact_id
        where c.email_key = $1 and i.purpose = $2`,
      [email, purpose],
    );
    return rows[0];
  }

  describe("emisión en el alta", () => {
    it("el alta crea una verificación de 30 min y un correo pendiente con el token cifrado (nunca en claro)", async () => {
      await create(input("emision@example.test"));
      const { rows } = await su.query(
        `select v.purpose, round(extract(epoch from v.expires_at - v.created_at) / 60)::int as ttl,
                o.event_key, o.kind, o.status, o.payload_encrypted
           from academy.verifications v join academy.outbox o on o.intent_id = v.intent_id`,
      );
      expect(rows).toHaveLength(1);
      const r = rows[0];
      expect(r).toMatchObject({ purpose: "waitlist_course", ttl: 30, kind: "verification_email", status: "pending" });
      const token = JSON.parse(openPayload(KEY, r.payload_encrypted, r.event_key)!).t as string;
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const dump = JSON.stringify((await su.query(`select * from academy.verifications, academy.outbox`)).rows);
      expect(dump).not.toContain(token);
      expect((r.payload_encrypted as Buffer).includes(Buffer.from(token))).toBe(false);
    });

    it("BE-10: si la transacción falla después de emitir, no queda intención, verificación, correo ni contador", async () => {
      await su.query(`create function academy.fail_outbox() returns trigger language plpgsql as $$
                      begin raise exception 'fallo simulado'; end $$`);
      await su.query(`create trigger fail_outbox before insert on academy.outbox for each row execute function academy.fail_outbox()`);
      try {
        await expect(create(input("aborta@example.test"))).rejects.toBeTruthy();
      } finally {
        await su.query(`drop trigger fail_outbox on academy.outbox`);
        await su.query(`drop function academy.fail_outbox()`);
      }
      for (const t of ["contacts", "intents", "verifications", "outbox", "rate_limits", "request_idempotency"]) {
        expect(await count(`select count(*) from academy.${t}`)).toBe(0);
      }
    });

    it("BE-04: altas simultáneas del mismo correo y propósito → una intención, un enlace vigente y un correo pendiente", async () => {
      await Promise.all(Array.from({ length: 6 }, () => create(input("simultanea@example.test"))));
      expect(await count(`select count(*) from academy.intents`)).toBe(1);
      expect(await count(`select count(*) from academy.verifications where used_at is null and revoked_at is null`)).toBe(1);
      expect(await count(`select count(*) from academy.outbox where status = 'pending'`)).toBe(1);
    });
  });

  describe("confirmación (POST explícito)", () => {
    it("BE-07: confirma el propósito exacto una sola vez, con evidencia por enlace; no toca marketing", async () => {
      const token = await requestAndDeliver("confirma@example.test");
      expect(await confirm(token)).toEqual({ kind: "confirmed", purpose: "waitlist_course", session: null });
      expect(await intentState("confirma@example.test")).toEqual({
        status: "confirmed",
        confirmed_at: true,
        confirmed_events: 1,
        marketing_events: 0,
        prefs: 0,
      });
      const ev = await su.query(`select method, notice_version from academy.consent_events where choice = 'confirmed'`);
      expect(ev.rows[0]).toEqual({ method: "email_link", notice_version: "v-test" });
      // Replay: el mismo enlace ya no sirve y no genera nada nuevo.
      expect(await confirm(token)).toEqual({ kind: "invalid" });
      expect((await intentState("confirma@example.test")).confirmed_events).toBe(1);
    });

    it("BE-07: confirmaciones simultáneas del mismo enlace → exactamente un consumo efectivo", async () => {
      const token = await requestAndDeliver("carrera-confirma@example.test");
      const results = await Promise.all(Array.from({ length: 6 }, () => confirm(token)));
      expect(results.filter((r) => r.kind === "confirmed")).toHaveLength(1);
      expect(results.filter((r) => r.kind === "invalid")).toHaveLength(5);
      expect((await intentState("carrera-confirma@example.test")).confirmed_events).toBe(1);
    });

    it("BE-08: token inexistente, de otro propósito y vencido no confirman", async () => {
      expect(await confirm("A".repeat(43))).toEqual({ kind: "invalid" });

      const roadmapToken = await requestAndDeliver("cruzado@example.test", "roadmap_delivery");
      await create(input("cruzado@example.test"));
      expect(await confirm(roadmapToken, "waitlist_course")).toEqual({ kind: "invalid" });
      expect((await intentState("cruzado@example.test")).status).toBe("accepted_pending");
      expect((await intentState("cruzado@example.test", "roadmap_delivery")).status).toBe("accepted_pending");

      const expired = await requestAndDeliver("vencido@example.test");
      await su.query(`update academy.verifications set created_at = now() - interval '2 hours', expires_at = now() - interval '1 minute'`);
      expect(await confirm(expired)).toEqual({ kind: "invalid" });
      expect((await intentState("vencido@example.test")).status).toBe("accepted_pending");
    });

    it("BE-08: al pedir otro enlace el anterior queda revocado; solo el nuevo confirma", async () => {
      const first = await requestAndDeliver("revocado@example.test");
      await su.query(`update academy.verifications set created_at = now() - interval '5 minutes'`);
      expect(await resend("revocado@example.test")).toEqual({ kind: "accepted", replay: false });
      const w = worker();
      await w.run();
      const second = tokenFrom(w.sender);
      expect(second).not.toBe(first);
      expect(await confirm(first)).toEqual({ kind: "invalid" });
      expect(await confirm(second)).toEqual({ kind: "confirmed", purpose: "waitlist_course", session: null });
    });

    it("BE-08: una dirección nueva no hereda la confirmación de otra", async () => {
      const token = await requestAndDeliver("original-conf@example.test");
      await confirm(token);
      await create(input("nueva-conf@example.test"));
      expect((await intentState("nueva-conf@example.test")).status).toBe("accepted_pending");
      expect(await confirm(token)).toEqual({ kind: "invalid" });
    });

    it("roadmap confirmado: un enlace de recuperación se consume sin duplicar evidencia ni cambiar el estado", async () => {
      const first = await requestAndDeliver("reacceso@example.test", "roadmap_delivery");
      expect(await confirm(first, "roadmap_delivery")).toMatchObject({ kind: "confirmed" });
      await su.query(`update academy.verifications set created_at = now() - interval '5 minutes'`);
      await resend("reacceso@example.test", "roadmap_delivery");
      const w = worker();
      await w.run();
      expect(await confirm(tokenFrom(w.sender), "roadmap_delivery")).toMatchObject({ kind: "confirmed" });
      expect((await intentState("reacceso@example.test", "roadmap_delivery")).confirmed_events).toBe(1);
    });

    it("el contador por origen frena la prueba de tokens y se conserva aunque el token sea inválido", async () => {
      const attempt = () => confirmToken(db, SECRET, 3, { token: "B".repeat(43), purpose: "waitlist_course", clientIp: "198.51.100.30" });
      for (let n = 0; n < 3; n++) expect(await attempt()).toEqual({ kind: "invalid" });
      expect((await attempt()).kind).toBe("rate_limited");
    });
  });

  describe("recuperación (BE-09)", () => {
    it("respuesta idéntica para un correo inexistente; no crea contactos, intenciones ni correos", async () => {
      expect(await resend("nadie@example.test")).toEqual({ kind: "accepted", replay: false });
      expect(await count(`select count(*) from academy.contacts`)).toBe(0);
      expect(await count(`select count(*) from academy.intents`)).toBe(0);
      expect(await count(`select count(*) from academy.outbox`)).toBe(0);
    });

    it("espera mínima: dentro de 60 s no rota; después revoca, cancela el correo pendiente y encola uno nuevo", async () => {
      await create(input("espera@example.test"));
      await resend("espera@example.test");
      expect(await count(`select count(*) from academy.verifications`)).toBe(1);
      await su.query(`update academy.verifications set created_at = now() - interval '2 minutes'`);
      await resend("espera@example.test");
      const v = await su.query(`select (revoked_at is not null) as revoked from academy.verifications order by created_at`);
      expect(v.rows.map((r) => r.revoked)).toEqual([true, false]);
      expect((await outboxRows()).map((o) => [o.status, o.payload, o.last_error])).toEqual([
        ["cancelled", false, "superseded"],
        ["pending", true, null],
      ]);
    });

    it("no cambia consentimiento ni preferencias; con el curso confirmado no hace nada", async () => {
      const token = await requestAndDeliver("sin-cambios@example.test");
      await confirm(token);
      await su.query(`update academy.verifications set created_at = now() - interval '5 minutes'`);
      const events = await count(`select count(*) from academy.consent_events`);
      await resend("sin-cambios@example.test");
      expect(await count(`select count(*) from academy.consent_events`)).toBe(events);
      expect(await count(`select count(*) from academy.verifications`)).toBe(1);
      expect(await count(`select count(*) from academy.outbox where status = 'pending'`)).toBe(0);
      expect(await intentState("sin-cambios@example.test")).toMatchObject({ status: "confirmed", marketing_events: 0, prefs: 0 });
    });

    it("una nueva alta del mismo correo pendiente equivale a pedir otro enlace (con la misma espera mínima)", async () => {
      await create(input("re-alta@example.test"));
      await create(input("re-alta@example.test"));
      expect(await count(`select count(*) from academy.verifications`)).toBe(1);
      await su.query(`update academy.verifications set created_at = now() - interval '2 minutes'`);
      await create(input("re-alta@example.test"));
      expect(await count(`select count(*) from academy.verifications`)).toBe(2);
      expect(await count(`select count(*) from academy.verifications where revoked_at is null`)).toBe(1);
    });

    it("límites persistentes por correo/propósito, por origen y global, también para correos inexistentes", async () => {
      const perEmail = { ...OPEN_RESEND, perEmailHour: 2 };
      expect((await resend("fantasma@example.test", "waitlist_course", perEmail)).kind).toBe("accepted");
      expect((await resend("fantasma@example.test", "waitlist_course", perEmail)).kind).toBe("accepted");
      expect((await resend("fantasma@example.test", "waitlist_course", perEmail)).kind).toBe("rate_limited");
      expect((await resend("fantasma@example.test", "roadmap_delivery", perEmail)).kind).toBe("accepted");

      await su.query(`truncate academy.rate_limits`);
      const perOrigin = { ...OPEN_RESEND, perOrigin10min: 1 };
      expect((await resend("o1@example.test", "waitlist_course", perOrigin, "198.51.100.9")).kind).toBe("accepted");
      expect((await resend("o2@example.test", "waitlist_course", perOrigin, "198.51.100.9")).kind).toBe("rate_limited");

      await su.query(`truncate academy.rate_limits`);
      const global = { ...OPEN_RESEND, globalDay: 3 };
      const results = await Promise.all(Array.from({ length: 8 }, (_, n) => resend(`g${n}@example.test`, "waitlist_course", global)));
      expect(results.filter((r) => r.kind === "accepted")).toHaveLength(3);
    });

    it("pedidos de recuperación simultáneos de la misma intención → un solo enlace vigente y un correo pendiente", async () => {
      await create(input("rec-simul@example.test"));
      await su.query(`update academy.verifications set created_at = now() - interval '5 minutes'`);
      await Promise.all(Array.from({ length: 6 }, () => resend("rec-simul@example.test")));
      expect(await count(`select count(*) from academy.verifications where revoked_at is null and used_at is null`)).toBe(1);
      expect(await count(`select count(*) from academy.verifications`)).toBe(2);
      expect(await count(`select count(*) from academy.outbox where status = 'pending'`)).toBe(1);
    });
  });

  describe("procesador del outbox (BE-11, BE-12)", () => {
    it("envía el enlace del propósito exacto al destinatario y deja el mensaje enviado, sin payload", async () => {
      await create(input("Envio@Example.test"));
      const w = worker();
      expect(await w.run()).toMatchObject({ claimed: 1, sent: 1 });
      const msg = w.sender.sent[0]!;
      expect(msg.to).toBe("Envio@example.test");
      expect(msg.subject).toBe("Confirma tu registro en la lista de espera");
      expect(msg.text).toMatch(new RegExp(`^${ORIGIN}/confirmar\\?p=curso#[A-Za-z0-9_-]{43}$`, "m"));
      expect(msg.idempotencyKey).toMatch(/^verify:[0-9a-f-]{36}$/);
      expect(await outboxRows()).toEqual([
        { status: "sent", attempts: 1, payload: false, last_error: null, provider_message_id: expect.stringMatching(/^fake-/) },
      ]);
      expect(await w.run()).toMatchObject({ claimed: 0 });
    });

    it("timeout y fallo transitorio: reintenta más tarde con la MISMA clave y el mismo enlace; luego envía", async () => {
      await create(input("reintento@example.test"));
      const w = worker({ scenarios: ["timeout", "retry"] });
      expect(await w.run()).toMatchObject({ retried: 1 });
      expect((await outboxRows())[0]).toMatchObject({ status: "pending", attempts: 1, payload: true, last_error: "timeout" });
      expect(await count(`select extract(epoch from next_attempt_at - now()) from academy.outbox`)).toBeGreaterThan(20);
      expect(await w.run()).toMatchObject({ claimed: 0 }); // todavía no le toca
      await su.query(`update academy.outbox set next_attempt_at = now()`);
      expect(await w.run()).toMatchObject({ retried: 1 });
      await su.query(`update academy.outbox set next_attempt_at = now()`);
      expect(await w.run()).toMatchObject({ sent: 1 });
      expect((await outboxRows())[0]).toMatchObject({ status: "sent", attempts: 3, payload: false });
      expect(w.sender.sent).toHaveLength(1);
      const key = (await su.query(`select event_key from academy.outbox`)).rows[0].event_key;
      expect(w.sender.sent[0]!.idempotencyKey).toBe(key);
    });

    it("rechazo definitivo y tope de intentos → fallido (dead letter) sin payload", async () => {
      await create(input("rechazo@example.test"));
      expect(await worker({ scenarios: ["permanent"] }).run()).toMatchObject({ failed: 1 });
      expect((await outboxRows())[0]).toMatchObject({ status: "failed", payload: false, last_error: "fake_rejected" });

      await create(input("agotado@example.test"));
      const w = worker({ scenarios: ["retry", "retry", "retry"], maxAttempts: 3 });
      for (let n = 0; n < 3; n++) {
        await su.query(`update academy.outbox set next_attempt_at = now() where status = 'pending'`);
        await w.run();
      }
      expect((await outboxRows())[1]).toMatchObject({
        status: "failed",
        attempts: 3,
        payload: false,
        last_error: "fake_unavailable:max_attempts",
      });
    });

    it("cuota del proveedor: no se da por fallido; se reprograma al menos una hora", async () => {
      await create(input("cuota-proveedor@example.test"));
      expect(await worker({ scenarios: ["quota"] }).run()).toMatchObject({ retried: 1 });
      expect((await outboxRows())[0]).toMatchObject({ status: "pending", payload: true, last_error: "fake_quota" });
      expect(await count(`select extract(epoch from next_attempt_at - now()) from academy.outbox`)).toBeGreaterThanOrEqual(3590);
    });

    it("tope propio diario: frena antes del proveedor, deja el resto en cola hasta la medianoche UTC y no consume cupo de más", async () => {
      for (let n = 0; n < 3; n++) await create(input(`tope${n}@example.test`));
      const w = worker({ sendLimitDay: 2 });
      expect(await w.run()).toMatchObject({ claimed: 3, sent: 2, deferred: 1 });
      expect(w.sender.sent).toHaveLength(2);
      expect((await outboxRows()).find((r) => r.status === "pending")).toMatchObject({
        attempts: 0,
        payload: true,
        last_error: "send_limit_reached",
      });
      expect(
        await count(
          `select count(*) from academy.outbox where status = 'pending'
              and next_attempt_at = (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') + interval '1 day'`,
        ),
      ).toBe(1);
      const day = await su.query(`select count from academy.rate_limits where bucket = $1`, [fingerprint(SECRET, "send", "day")]);
      expect(day.rows[0].count).toBe(2);
    });

    it("tope propio mensual: también frena", async () => {
      for (let n = 0; n < 2; n++) await create(input(`mes${n}@example.test`));
      expect(await worker({ sendLimitMonth: 1 }).run()).toMatchObject({ sent: 1, deferred: 1 });
    });

    it("BE-12: enlace vencido o a punto de vencer antes de salir → se cancela, no se envía", async () => {
      await create(input("tarde@example.test"));
      await su.query(`update academy.verifications set expires_at = now() + interval '30 seconds'`);
      const w = worker();
      expect(await w.run()).toMatchObject({ cancelled: 1 });
      expect(w.sender.sent).toHaveLength(0);
      expect((await outboxRows())[0]).toMatchObject({ status: "cancelled", payload: false, last_error: "expired_before_send" });
    });

    it("BE-12: si el enlace ya se usó antes de salir el correo, el correo obsoleto se cancela", async () => {
      await create(input("obsoleto@example.test"));
      const row = (await su.query(`select event_key, payload_encrypted from academy.outbox`)).rows[0];
      const token = JSON.parse(openPayload(KEY, row.payload_encrypted, row.event_key)!).t as string;
      expect(await confirm(token)).toMatchObject({ kind: "confirmed" });
      const w = worker();
      expect(await w.run()).toMatchObject({ cancelled: 1 });
      expect(w.sender.sent).toHaveLength(0);
      expect((await outboxRows())[0]).toMatchObject({ status: "cancelled", payload: false, last_error: "superseded" });
    });

    it("payload ilegible (otra clave) → fallido, nunca se envía", async () => {
      await create(input("ilegible@example.test"));
      const w = worker({ outboxKey: randomBytes(32) });
      expect(await w.run()).toMatchObject({ failed: 1 });
      expect(w.sender.sent).toHaveLength(0);
      expect((await outboxRows())[0]).toMatchObject({ status: "failed", payload: false, last_error: "payload_unreadable" });
    });

    it("dos procesadores a la vez no toman el mismo mensaje (SKIP LOCKED)", async () => {
      for (let n = 0; n < 8; n++) await create(input(`paralelo${n}@example.test`));
      const a = worker();
      const b = worker();
      const [ra, rb] = await Promise.all([a.run(5), b.run(5)]);
      expect(ra.claimed + rb.claimed).toBe(8);
      const keys = [...a.sender.sent, ...b.sender.sent].map((m) => m.idempotencyKey);
      expect(keys).toHaveLength(8);
      expect(new Set(keys).size).toBe(8);
    });

    it("lease vigente se respeta; lease vencido (procesador caído) se recupera con la misma clave", async () => {
      await create(input("lease@example.test"));
      await su.query(`update academy.outbox set status = 'processing', lease_until = now() + interval '1 minute'`);
      const w = worker();
      expect(await w.run()).toMatchObject({ claimed: 0 });
      await su.query(`update academy.outbox set lease_until = now() - interval '1 second'`);
      expect(await w.run()).toMatchObject({ claimed: 1, sent: 1 });
      expect((await outboxRows())[0]).toMatchObject({ status: "sent", payload: false });
    });

    it("un procesador cuyo lease fue tomado por otro no pisa el resultado", async () => {
      await create(input("pisar@example.test"));
      const slow = createFakeSender();
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => (release = r));
      const cfg: WorkerConfig = {
        sender: async (m) => {
          await gate;
          return slow(m);
        },
        outboxKey: KEY,
        secret: SECRET,
        origin: ORIGIN,
        ttlMinutes: 30,
        sendLimitDay: 1000,
        sendLimitMonth: 1000,
        marketingEnabled: true,
      };
      const first = processOutbox(db, cfg);
      // Mientras el primero espera al proveedor, su lease vence y otro procesador termina el mensaje.
      await new Promise((r) => setTimeout(r, 200));
      await su.query(`update academy.outbox set lease_until = now() - interval '1 second'`);
      await worker({ scenarios: ["permanent"] }).run();
      release();
      await first;
      expect((await outboxRows())[0]).toMatchObject({ status: "failed", last_error: "fake_rejected" });
    });

    it("el rol de aplicación no puede borrar mensajes del outbox ni cambiar su clave de envío", async () => {
      const app = await connect(fresh.appUrl);
      try {
        await expect(app.query(`delete from academy.outbox`)).rejects.toMatchObject({ code: "42501" });
        await expect(app.query(`update academy.outbox set event_key = 'x'`)).rejects.toMatchObject({ code: "42501" });
      } finally {
        await app.end();
      }
    });
  });
});
