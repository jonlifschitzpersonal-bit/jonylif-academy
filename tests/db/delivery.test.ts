import { createHash, randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { normalizeEmail } from "@/domain/contacts/email";
import type { RequestablePurpose } from "@/domain/intents/contract";
import type { Delivery } from "@/domain/catalog/delivery";
import { createDb, type Db } from "@/server/db/client";
import { checkDeliverySession } from "@/server/delivery/access";
import { handleDeliveryFile } from "@/server/delivery/http";
import { filesystemStorage, type DeliveryStorage } from "@/server/delivery/storage";
import { createFakeSender } from "@/server/email/fake";
import { parseServerEnv } from "@/server/env";
import { createIntent, type IntentLimits } from "@/server/intents/create";
import { resendLink, type ResendLimits } from "@/server/intents/resend";
import { processOutbox } from "@/server/outbox/worker";
import { confirmToken } from "@/server/verification/confirm";
import { handleConfirm } from "@/server/verification/http";
import type { LinkPolicy } from "@/server/verification/issue";
import { DELIVERY_ENV, FIXTURE_DELIVERY, FIXTURE_DIR, FIXTURE_MARKER } from "../fixtures/delivery";
import { connect, freshDatabase } from "./helpers";

/**
 * DEV-11 contra PostgreSQL 17 real con el rol de aplicación: confirmación → derecho + sesión → archivo verificado.
 * BE-07 (replay sin segundo acceso), BE-13 (accesos indebidos) y BE-14 (fixture con checksum, solo tras confirmar).
 * Se usan los handlers reales con la base real; solo se inyectan la entrega sintética y su carpeta de fixtures.
 */
const SECRET = "clave-sintetica-de-pruebas-0123456789abcdef";
const OPEN: IntentLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const OPEN_RESEND: ResendLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const KEY = randomBytes(32);
const LINKS: LinkPolicy = { ttlMinutes: 30, cooldownSeconds: 0, outboxKey: KEY, unsubscribeDays: 365 };
const ORIGIN = "https://academia.example";
const TOKEN_IN_TEXT = /#([A-Za-z0-9_-]{43})/;
const COOKIE_RE = /^__Secure-ja_r00=([A-Za-z0-9_-]{43}); Path=\/recursos\/roadmap; Max-Age=900; HttpOnly; SameSite=Strict; Secure$/;
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

describe("entrega protegida de R00 en PostgreSQL real (DEV-11)", () => {
  let fresh: Awaited<ReturnType<typeof freshDatabase>>;
  let db: Db;
  let su: pg.Client;
  let envVars: Record<string, string>;

  beforeAll(async () => {
    fresh = await freshDatabase();
    db = createDb(fresh.appUrl, { max: 10 });
    su = await connect(fresh.superUrl);
    envVars = {
      ...DELIVERY_ENV,
      APP_ORIGIN: ORIGIN,
      CAPTURE_ENABLED: "true",
      DATABASE_URL: fresh.appUrl,
      RATE_LIMIT_SECRET: SECRET,
      OUTBOX_ENCRYPTION_KEY: KEY.toString("base64"),
    };
  });
  afterAll(async () => {
    await db.end();
    await su.end();
    await fresh.drop();
  });
  beforeEach(async () => {
    await su.query(`truncate academy.contacts, academy.request_idempotency, academy.rate_limits, academy.consent_events cascade`);
  });

  const env = () => parseServerEnv(envVars);

  function confirmDeps(delivery: Delivery | null = FIXTURE_DELIVERY) {
    return { env, db: () => db, roadmapDelivery: delivery, log: vi.fn() };
  }
  function fileDeps(opts: { delivery?: Delivery | null; storage?: DeliveryStorage } = {}) {
    const log = vi.fn();
    return {
      deps: {
        env,
        db: () => db,
        delivery: opts.delivery === undefined ? FIXTURE_DELIVERY : opts.delivery,
        storage: () => opts.storage ?? filesystemStorage(FIXTURE_DIR),
        log,
      },
      log,
    };
  }

  /** Alta + correo fake: devuelve el token que la persona lee en su buzón. */
  async function requestLink(email: string, purpose: RequestablePurpose = "roadmap_delivery"): Promise<string> {
    const n = normalizeEmail(email);
    if (!n.ok) throw new Error("email inválido");
    await createIntent(
      db,
      SECRET,
      OPEN,
      { purpose, email: n.email, emailKey: n.key, marketing: false, noticeVersion: "v-test", idempotencyKey: randomUUID(), clientIp: null },
      LINKS,
    );
    return await deliverMail();
  }
  async function recoverLink(email: string): Promise<string> {
    const n = normalizeEmail(email);
    if (!n.ok) throw new Error("email inválido");
    const r = await resendLink(db, SECRET, OPEN_RESEND, { purpose: "roadmap_delivery", emailKey: n.key, idempotencyKey: randomUUID(), clientIp: null }, LINKS);
    expect(r.kind).toBe("accepted");
    return await deliverMail();
  }
  async function deliverMail(): Promise<string> {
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
    });
    return TOKEN_IN_TEXT.exec(sender.sent.at(-1)!.text)![1]!;
  }

  /** POST /api/confirm real: devuelve estado, cuerpo y la cookie (si la hubo). */
  async function confirmViaHttp(token: string, purpose = "roadmap_delivery", delivery: Delivery | null = FIXTURE_DELIVERY) {
    const res = await handleConfirm(
      new Request(`${ORIGIN}/api/confirm`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({ token, purpose }),
      }),
      confirmDeps(delivery),
    );
    const setCookie = res.headers.get("set-cookie");
    return { status: res.status, body: await res.json(), setCookie, session: setCookie ? COOKIE_RE.exec(setCookie)?.[1] ?? null : null };
  }

  const getFile = (format: "pdf" | "html", session: string | null, opts: Parameters<typeof fileDeps>[0] = {}) =>
    handleDeliveryFile(
      new Request(`${ORIGIN}/recursos/roadmap/${format === "pdf" ? "descarga" : "guia"}`, session ? { headers: { cookie: `__Secure-ja_r00=${session}` } } : {}),
      format,
      fileDeps(opts).deps,
    );

  async function count(sql: string): Promise<number> {
    return (await su.query<{ n: number }>(`select (${sql})::int as n`)).rows[0]!.n;
  }

  it("BE-14: el fixture sintético con checksum correcto se entrega solo tras confirmar, con cabeceras privadas", async () => {
    const token = await requestLink("entrega@example.test");
    // Antes de confirmar no hay derecho ni sesión: nada que entregar.
    expect(await count(`select count(*) from academy.resource_access`)).toBe(0);
    expect((await getFile("pdf", null)).status).toBe(303);

    const c = await confirmViaHttp(token);
    expect(c).toMatchObject({ status: 200, body: { status: "confirmed", purpose: "roadmap_delivery", delivery: "authorized" } });
    expect(c.session).not.toBeNull();
    expect(JSON.stringify(c.body)).not.toContain(c.session!);
    // La base guarda el hash de la credencial, nunca la credencial.
    const stored = await su.query<{ token_hash: Buffer; ttl: number }>(
      `select token_hash, round(extract(epoch from expires_at - created_at) / 60)::int as ttl from academy.access_sessions`,
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0]!.ttl).toBe(15);
    expect(stored.rows[0]!.token_hash.toString("hex")).toBe(sha(Buffer.from(c.session!, "utf8")));

    const pdf = await getFile("pdf", c.session);
    expect(pdf.status).toBe(200);
    const pdfBytes = new Uint8Array(await pdf.arrayBuffer());
    expect(sha(pdfBytes)).toBe(FIXTURE_DELIVERY.pdf.sha256);
    expect(pdf.headers.get("content-type")).toBe("application/pdf");
    expect(pdf.headers.get("content-disposition")).toContain('attachment; filename="guia-fixture.pdf"');
    expect(pdf.headers.get("content-length")).toBe(String(FIXTURE_DELIVERY.pdf.bytes));
    for (const r of [pdf]) {
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("x-robots-tag")).toContain("noindex");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    }

    const html = await getFile("html", c.session);
    expect(html.status).toBe(200);
    const text = await html.text();
    expect(sha(Buffer.from(text, "utf8"))).toBe(FIXTURE_DELIVERY.html.sha256);
    expect(text).toContain(FIXTURE_MARKER);
    expect(html.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(html.headers.get("content-security-policy")).toMatch(/sandbox allow-scripts/);
    expect(html.headers.get("content-security-policy")).not.toContain("allow-same-origin");
  });

  it("BE-07: replay y confirmaciones simultáneas no crean un segundo derecho ni una segunda sesión", async () => {
    const token = await requestLink("carrera@example.test");
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        confirmToken(db, SECRET, 1000, { token, purpose: "roadmap_delivery", clientIp: null }, { delivery: FIXTURE_DELIVERY, ttlMinutes: 15 }),
      ),
    );
    expect(results.filter((r) => r.kind === "confirmed")).toHaveLength(1);
    expect(results.filter((r) => r.kind === "invalid")).toHaveLength(3);
    expect((await confirmViaHttp(token)).status).toBe(410);
    expect(await count(`select count(*) from academy.resource_access`)).toBe(1);
    expect(await count(`select count(*) from academy.access_sessions`)).toBe(1);
  });

  it("recuperación: un enlace nuevo abre otra sesión sobre el MISMO derecho y revoca la anterior", async () => {
    const first = await confirmViaHttp(await requestLink("recupera@example.test"));
    const second = await confirmViaHttp(await recoverLink("recupera@example.test"));
    expect(second.body).toMatchObject({ delivery: "authorized" });
    expect(second.session).not.toBe(first.session);
    expect(await count(`select count(*) from academy.resource_access`)).toBe(1);
    expect(await count(`select count(*) from academy.access_sessions where revoked_at is null`)).toBe(1);
    expect((await getFile("pdf", first.session)).status).toBe(303);
    expect((await getFile("pdf", second.session)).status).toBe(200);
    // La recuperación no tocó marketing ni duplicó la evidencia de confirmación.
    expect(await count(`select count(*) from academy.consent_events where purpose = 'marketing'`)).toBe(0);
    expect(await count(`select count(*) from academy.consent_events where choice = 'confirmed'`)).toBe(1);
  });

  it("BE-13: sesión vencida, sesión revocada, credencial inventada y versión distinta no entregan nada", async () => {
    const c = await confirmViaHttp(await requestLink("vence@example.test"));
    expect((await getFile("html", c.session)).status).toBe(200);

    // Credencial inventada con forma válida.
    const fake = randomBytes(32).toString("base64url");
    expect((await getFile("pdf", fake)).status).toBe(303);
    expect(await checkDeliverySession(db, fake, FIXTURE_DELIVERY)).toBe("no_access");

    // Otra versión aprobada (p. ej. R00 2.0): el derecho de la versión anterior no alcanza.
    const next: Delivery = { ...FIXTURE_DELIVERY, version: "0.0.1-fixture" };
    expect(await checkDeliverySession(db, c.session, next)).toBe("no_access");
    expect((await getFile("pdf", c.session, { delivery: next })).status).toBe(303);

    // Vencida (reloj de la base).
    await su.query(`update academy.access_sessions set created_at = now() - interval '20 minutes', expires_at = now() - interval '1 second'`);
    expect(await checkDeliverySession(db, c.session, FIXTURE_DELIVERY)).toBe("no_access");
    const r = await getFile("pdf", c.session);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`${ORIGIN}/recursos/roadmap/gracias`);
    expect(r.body).toBeNull();
  });

  it("BE-13: derecho revocado deniega; una recuperación posterior confirma el correo pero no reabre el acceso", async () => {
    const c = await confirmViaHttp(await requestLink("revocado@example.test"));
    await su.query(`update academy.resource_access set revoked_at = now()`);
    expect(await checkDeliverySession(db, c.session, FIXTURE_DELIVERY)).toBe("denied");
    expect((await getFile("pdf", c.session)).status).toBe(303);

    const again = await confirmViaHttp(await recoverLink("revocado@example.test"));
    expect(again).toMatchObject({ status: 200, body: { delivery: "not_available" }, setCookie: null });
    expect(await count(`select count(*) from academy.resource_access where revoked_at is null`)).toBe(0);
  });

  it("BE-13: gate cerrado (sin entrega aprobada) da 404 aunque la sesión sea válida; la confirmación del roadmap se cierra", async () => {
    const token = await requestLink("gate@example.test");
    const c = await confirmViaHttp(token);
    expect((await getFile("pdf", c.session, { delivery: null })).status).toBe(404);
    // Con la entrega cerrada, la confirmación del roadmap tampoco está disponible.
    const token2 = await recoverLink("gate@example.test");
    expect((await confirmViaHttp(token2, "roadmap_delivery", null)).status).toBe(503);
  });

  it("BE-14: archivo alterado o ausente en el almacenamiento → aviso de error, nunca bytes ni éxito", async () => {
    const c = await confirmViaHttp(await requestLink("alterado@example.test"));
    const tampered: DeliveryStorage = {
      read: async (_i, _v, _f, max) => Buffer.alloc(Math.min(max, FIXTURE_DELIVERY.pdf.bytes), 0x41),
      size: async () => FIXTURE_DELIVERY.pdf.bytes,
    };
    const missing: DeliveryStorage = filesystemStorage(`${FIXTURE_DIR}no-existe`);
    for (const storage of [tampered, missing]) {
      const { deps, log } = fileDeps({ storage });
      const r = await handleDeliveryFile(
        new Request(`${ORIGIN}/recursos/roadmap/descarga`, { headers: { cookie: `__Secure-ja_r00=${c.session}` } }),
        "pdf",
        deps,
      );
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe(`${ORIGIN}/recursos/roadmap/gracias?entrega=error`);
      expect(r.body).toBeNull();
      expect(log).toHaveBeenCalledWith("delivery.file_error", expect.objectContaining({ format: "pdf" }));
      expect(JSON.stringify(log.mock.calls)).not.toContain(c.session!);
    }
  });

  it("curso y roadmap son independientes: confirmar el curso no crea derecho ni cookie; el roadmap no inscribe al curso", async () => {
    const course = await confirmViaHttp(await requestLink("ambos@example.test", "waitlist_course"), "waitlist_course");
    expect(course).toMatchObject({ status: 200, setCookie: null });
    expect(course.body).not.toHaveProperty("delivery");
    expect(await count(`select count(*) from academy.resource_access`)).toBe(0);

    await confirmViaHttp(await requestLink("solo-roadmap@example.test"));
    expect(await count(`select count(*) from academy.intents where purpose = 'waitlist_course'`)).toBe(1);
    expect(await count(`select count(*) from academy.marketing_preferences`)).toBe(0);
  });

  it("la base impide un derecho sobre una intención pendiente o de otro propósito (defensa en profundidad)", async () => {
    await requestLink("pendiente@example.test");
    await requestLink("curso@example.test", "waitlist_course");
    const app = await connect(fresh.appUrl);
    try {
      const ids = await su.query<{ id: string; purpose: string }>(`select id, purpose from academy.intents`);
      for (const { id } of ids.rows) {
        await expect(
          app.query(`insert into academy.resource_access (intent_id, resource_id, version) values ($1, 'R00', '1')`, [id]),
        ).rejects.toThrow();
      }
    } finally {
      await app.end();
    }
  });
});
