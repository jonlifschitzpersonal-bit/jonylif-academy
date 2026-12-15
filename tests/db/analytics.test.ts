import { randomBytes, randomUUID } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { normalizeEmail } from "@/domain/contacts/email";
import type { RequestablePurpose } from "@/domain/intents/contract";
import type { LinkPurpose } from "@/domain/verification/link";
import type { AnalyticsContext } from "@/server/analytics/record";
import { buildWeeklyReport, fetchReportData, weekStart } from "@/server/analytics/report";
import { applyRetention } from "@/server/analytics/retention";
import { createDb, type Db } from "@/server/db/client";
import { handleDeliveryFile } from "@/server/delivery/http";
import { filesystemStorage } from "@/server/delivery/storage";
import { createFakeSender } from "@/server/email/fake";
import { parseServerEnv } from "@/server/env";
import { createIntent, type CreateIntentInput, type IntentLimits } from "@/server/intents/create";
import { handleCreateIntent } from "@/server/intents/http";
import { resendLink } from "@/server/intents/resend";
import { unsubscribe } from "@/server/marketing/unsubscribe";
import { readOpsStatus } from "@/server/ops/status";
import { processOutbox } from "@/server/outbox/worker";
import { confirmToken } from "@/server/verification/confirm";
import { handleConfirm } from "@/server/verification/http";
import type { LinkPolicy } from "@/server/verification/issue";
import { DELIVERY_ENV, FIXTURE_DELIVERY, FIXTURE_DIR } from "../fixtures/delivery";
import { connect, freshDatabase, sqlState } from "./helpers";

/**
 * DEV-13 contra PostgreSQL 17 real: eventos de negocio solo en la transición persistida, sin duplicados por
 * replays ni carreras (AN-04), separación solicitud / aceptación / entrega / archivo (AN-05), fallo de analítica
 * que no afecta la captación (AN-10), permisos (AN-09), retención, reporte por cohortes (AN-08) y estado
 * operativo. Solo datos sintéticos (example.test).
 */
const SECRET = "clave-sintetica-de-pruebas-0123456789abcdef";
const OPEN: IntentLimits = { perOrigin10min: 1000, perEmailHour: 1000, globalDay: 1000 };
const KEY = randomBytes(32);
const LINKS: LinkPolicy = { ttlMinutes: 30, cooldownSeconds: 0, outboxKey: KEY, unsubscribeDays: 365 };
const ORIGIN = "https://academia.example";
const CONFIRM_RE = /\/confirmar\?p=([a-z]+)#([A-Za-z0-9_-]{43})/;
const UNSUB_RE = /\/novedades\/baja#([A-Za-z0-9_-]{43})/;
const COOKIE_RE = /^__Secure-ja_r00=([A-Za-z0-9_-]{43});/;
const CAMPAIGN = {
  source: "youtube",
  medium: "organic_video",
  campaign: "roadmap_claude_code_2027",
  content: "legacy_agents_description",
  term: "r00",
};
const CTX: AnalyticsContext = { environment: "ci" };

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

describe("analítica en PostgreSQL real (DEV-13)", () => {
  let fresh: Awaited<ReturnType<typeof freshDatabase>>;
  let db: Db;
  let su: pg.Client;
  let envVars: Record<string, string>;

  beforeAll(async () => {
    fresh = await freshDatabase();
    db = createDb(fresh.appUrl, { max: 12 });
    su = await connect(fresh.superUrl);
    envVars = {
      ...DELIVERY_ENV,
      APP_ENV: "ci",
      APP_ORIGIN: ORIGIN,
      CAPTURE_ENABLED: "true",
      MARKETING_ENABLED: "true",
      ANALYTICS_ENABLED: "true",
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
    await su.query(
      `truncate academy.contacts, academy.request_idempotency, academy.rate_limits, academy.consent_events,
                academy.analytics_events, academy.analytics_daily cascade`,
    );
  });

  const env = () => parseServerEnv(envVars);
  const log = vi.fn();

  async function events(): Promise<Record<string, number>> {
    const { rows } = await su.query<{ event_name: string; n: number }>(
      `select event_name, count(*)::int as n from academy.analytics_events group by 1`,
    );
    return Object.fromEntries(rows.map((r) => [r.event_name, r.n]));
  }

  async function mail(): Promise<{ text: string }[]> {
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
    return sender.sent as { text: string }[];
  }
  async function lastLink(): Promise<{ purpose: LinkPurpose; token: string }> {
    const m = CONFIRM_RE.exec((await mail()).at(-1)!.text)!;
    const slug = m[1]!;
    const purpose = (slug === "curso" ? "waitlist_course" : slug === "roadmap" ? "roadmap_delivery" : "marketing") as LinkPurpose;
    return { purpose, token: m[2]! };
  }

  const postIntent = (body: Record<string, unknown>, key = randomUUID()) =>
    handleCreateIntent(
      new Request(`${ORIGIN}/api/intents`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify(body),
      }),
      { env, db: () => db, roadmapDelivery: FIXTURE_DELIVERY, log },
    );
  async function postConfirm(token: string, purpose: string) {
    const res = await handleConfirm(
      new Request(`${ORIGIN}/api/confirm`, {
        method: "POST",
        headers: { origin: ORIGIN, "content-type": "application/json" },
        body: JSON.stringify({ token, purpose }),
      }),
      { env, db: () => db, roadmapDelivery: FIXTURE_DELIVERY, log },
    );
    return { status: res.status, session: COOKIE_RE.exec(res.headers.get("set-cookie") ?? "")?.[1] ?? null };
  }
  const getFile = (format: "pdf" | "html", session: string) =>
    handleDeliveryFile(
      new Request(`${ORIGIN}/recursos/roadmap/${format === "pdf" ? "descarga" : "guia"}`, { headers: { cookie: `__Secure-ja_r00=${session}` } }),
      format,
      { env, db: () => db, delivery: FIXTURE_DELIVERY, storage: () => filesystemStorage(FIXTURE_DIR), log },
    );

  describe("AN-04/05 · eventos de negocio desde la transición persistida", () => {
    it("escenario obligatorio de S05_P04 §5: R00 dos veces, confirma una, abre la guía dos veces, descarga el PDF, confirma lista, sin novedades", async () => {
      const r00 = { purpose: "roadmap_delivery", email: "escenario@example.test", marketing: false, notice_version: CAPTURE_NOTICE_VERSION };
      const key = randomUUID();
      expect((await postIntent({ ...r00, campaign: CAMPAIGN }, key)).status).toBe(202);
      // Doble clic con la misma clave (replay) y un segundo pedido con otra clave: no son leads nuevos.
      expect((await postIntent({ ...r00, campaign: CAMPAIGN }, key)).status).toBe(202);
      expect((await postIntent(r00)).status).toBe(202);
      const link = await lastLink();
      const c = await postConfirm(link.token, "roadmap_delivery");
      expect(c.status).toBe(200);
      expect((await getFile("html", c.session!)).status).toBe(200);
      expect((await getFile("html", c.session!)).status).toBe(200);
      expect((await getFile("pdf", c.session!)).status).toBe(200);
      // Recuperación: otro enlace, otra confirmación del mismo roadmap. No es una confirmación nueva.
      const n = normalizeEmail("escenario@example.test");
      if (!n.ok) throw new Error();
      await resendLink(db, SECRET, OPEN, { purpose: "roadmap_delivery", emailKey: n.key, idempotencyKey: randomUUID(), clientIp: null }, LINKS);
      expect((await postConfirm((await lastLink()).token, "roadmap_delivery")).status).toBe(200);

      expect((await postIntent({ ...r00, purpose: "waitlist_course" })).status).toBe(202);
      expect((await postConfirm((await lastLink()).token, "waitlist_course")).status).toBe(200);

      expect(await events()).toEqual({
        roadmap_request: 1,
        roadmap_email_confirmed: 1,
        roadmap_guide_open: 2,
        waitlist_signup_requested: 1,
        waitlist_signup_confirmed: 1,
      });
      // Sin opt-in, sin «entrega» ni «descarga exitosa» (NA): el PDF servido no genera evento.
      // Campaña: la solicitud y su confirmación la llevan; la lista (sin campaña) queda desconocida.
      const { rows } = await su.query(
        `select event_name, utm_source, utm_content, cohort_date is not null as cohort, environment, emitter
           from academy.analytics_events order by event_name`,
      );
      expect(rows).toEqual([
        { event_name: "roadmap_email_confirmed", utm_source: "youtube", utm_content: "legacy_agents_description", cohort: true, environment: "ci", emitter: "server" },
        { event_name: "roadmap_guide_open", utm_source: null, utm_content: null, cohort: false, environment: "ci", emitter: "server" },
        { event_name: "roadmap_guide_open", utm_source: null, utm_content: null, cohort: false, environment: "ci", emitter: "server" },
        { event_name: "roadmap_request", utm_source: "youtube", utm_content: "legacy_agents_description", cohort: false, environment: "ci", emitter: "server" },
        { event_name: "waitlist_signup_confirmed", utm_source: null, utm_content: null, cohort: true, environment: "ci", emitter: "server" },
        { event_name: "waitlist_signup_requested", utm_source: null, utm_content: null, cohort: false, environment: "ci", emitter: "server" },
      ]);

      // Reporte (AN-08) con el rol de solo lectura: una confirmación por propósito; no se suman como personas.
      const rep = await connect(fresh.reportingUrl);
      try {
        const today = (await rep.query<{ d: string }>(`select (now() at time zone 'America/Argentina/Buenos_Aires')::date::text as d`)).rows[0]!.d;
        const w = weekStart(today);
        const data = await fetchReportData(rep, w, "ci");
        const report = buildWeeklyReport({ ...data, youtube: [], weeks: [w], environment: "ci" });
        const total = report.csv.find((r) => r.placement === "total")!;
        expect(total).toMatchObject({
          roadmap_requests: "1",
          roadmap_confirmed: "1",
          roadmap_confirmation_rate: "1.000",
          waitlist_requests: "1",
          waitlist_confirmed: "1",
          marketing_opt_ins: "0",
          guide_opens: "2",
          pdf_download_clicks: "0",
          delivery_success: "NA",
          downloads_measured: "NA",
          sessions: "NA",
          cohort_status: "en_maduracion",
        });
        expect(report.csv.find((r) => r.placement === "legacy_agents")).toMatchObject({ roadmap_requests: "1", roadmap_confirmed: "1" });
        // Producción no tiene eventos: todo NA, nunca 0 %.
        const prod = buildWeeklyReport({ ...(await fetchReportData(rep, w, "production")), youtube: [], weeks: [w], environment: "production" });
        expect(prod.csv.find((r) => r.placement === "total")).toMatchObject({ roadmap_requests: "NA", roadmap_confirmation_rate: "NA" });
      } finally {
        await rep.end();
      }
    });

    it("dos confirmaciones simultáneas del mismo enlace: una sola confirmación registrada", async () => {
      await createIntent(db, SECRET, OPEN, input("carrera@example.test"), LINKS, CTX);
      const { token } = await lastLink();
      const results = await Promise.all(
        Array.from({ length: 6 }, () => confirmToken(db, SECRET, 1000, { token, purpose: "waitlist_course", clientIp: null }, null, null, CTX)),
      );
      expect(results.filter((r) => r.kind === "confirmed")).toHaveLength(1);
      expect(await events()).toEqual({ waitlist_signup_requested: 1, waitlist_signup_confirmed: 1 });
    });

    it("solicitudes simultáneas del mismo correo: una sola solicitud registrada", async () => {
      await Promise.all(Array.from({ length: 6 }, () => createIntent(db, SECRET, OPEN, input("simul@example.test"), LINKS, CTX)));
      expect(await events()).toEqual({ waitlist_signup_requested: 1 });
    });

    it("novedades: opt-in solo con su propia confirmación; una baja y un alta nueva confirmada es otro opt-in", async () => {
      await createIntent(db, SECRET, OPEN, input("nov@example.test", { marketing: true }), LINKS, CTX);
      const course = await lastLink();
      await confirmToken(db, SECRET, 1000, { token: course.token, purpose: course.purpose, clientIp: null }, null, LINKS, CTX);
      expect((await events()).marketing_opt_in).toBeUndefined();
      const mails = await mail();
      const mk = CONFIRM_RE.exec(mails.at(-1)!.text)!;
      const unsubToken = UNSUB_RE.exec(mails.at(-1)!.text)![1]!;
      await confirmToken(db, SECRET, 1000, { token: mk[2]!, purpose: "marketing", clientIp: null }, null, LINKS, CTX);
      expect((await events()).marketing_opt_in).toBe(1);

      await unsubscribe(db, SECRET, 1000, { token: unsubToken, noticeVersion: "v-baja", clientIp: null });
      await createIntent(db, SECRET, OPEN, input("nov@example.test", { marketing: true }), LINKS, CTX);
      const again = await mail();
      await confirmToken(db, SECRET, 1000, { token: CONFIRM_RE.exec(again.at(-1)!.text)![2]!, purpose: "marketing", clientIp: null }, null, LINKS, CTX);
      expect((await events()).marketing_opt_in).toBe(2);
    });
  });

  describe("AN-02/10 · apagada o fallando, la captación sigue igual", () => {
    it("sin contexto de analítica (apagada) no se escribe nada y el flujo es el mismo", async () => {
      await createIntent(db, SECRET, OPEN, { ...input("apagada@example.test"), attribution: CAMPAIGN }, LINKS, null);
      const { token } = await lastLink();
      expect((await confirmToken(db, SECRET, 1000, { token, purpose: "waitlist_course", clientIp: null }, null, null, null)).kind).toBe("confirmed");
      expect(await events()).toEqual({});
      expect((await su.query(`select count(*)::int as n from academy.intent_attribution`)).rows[0].n).toBe(0);
    });

    it("si registrar falla (sin permiso), el alta y la confirmación se completan y el fallo solo deja un código", async () => {
      await su.query(`revoke insert on academy.analytics_events from academy_app`);
      await su.query(`revoke select, insert on academy.intent_attribution from academy_app`);
      try {
        const onError = vi.fn();
        const ctx: AnalyticsContext = { environment: "ci", onError };
        const r = await createIntent(db, SECRET, OPEN, { ...input("falla@example.test"), attribution: CAMPAIGN }, LINKS, ctx);
        expect(r).toEqual({ kind: "accepted", replay: false });
        const { token } = await lastLink();
        expect((await confirmToken(db, SECRET, 1000, { token, purpose: "waitlist_course", clientIp: null }, null, null, ctx)).kind).toBe("confirmed");
        expect(onError).toHaveBeenCalledWith("42501");
        expect(onError.mock.calls.flat().every((c) => /^[0-9A-Z]{5}$/.test(c))).toBe(true);
        const st = await su.query(`select status from academy.intents`);
        expect(st.rows).toEqual([{ status: "confirmed" }]);
      } finally {
        await su.query(`grant insert on academy.analytics_events to academy_app`);
        await su.query(`grant select, insert on academy.intent_attribution to academy_app`);
      }
      expect(await events()).toEqual({});
    });
  });

  describe("AN-01 · sin datos de la persona en la analítica", () => {
    it("la tabla no tiene columnas de persona, contacto, intención, sesión, IP, URL ni referrer", async () => {
      const { rows } = await su.query<{ column_name: string }>(
        `select column_name from information_schema.columns where table_schema = 'academy' and table_name = 'analytics_events' order by 1`,
      );
      expect(rows.map((r) => r.column_name)).toEqual([
        "cohort_date",
        "emitter",
        "environment",
        "event_id",
        "event_name",
        "occurred_at",
        "page_key",
        "purpose",
        "resource_id",
        "resource_version",
        "schema_version",
        "utm_campaign",
        "utm_content",
        "utm_medium",
        "utm_source",
        "utm_term",
      ]);
    });

    it("canario: tras un recorrido completo, ningún correo ni identificador interno aparece en los eventos", async () => {
      await createIntent(db, SECRET, OPEN, { ...input("canario-7731@example.test"), attribution: CAMPAIGN }, LINKS, CTX);
      const { token } = await lastLink();
      await confirmToken(db, SECRET, 1000, { token, purpose: "waitlist_course", clientIp: null }, null, null, CTX);
      const ids = await su.query<{ id: string }>(`select id::text from academy.contacts union all select id::text from academy.intents`);
      const dump = JSON.stringify((await su.query(`select * from academy.analytics_events`)).rows);
      expect(dump).not.toContain("canario-7731");
      expect(dump).not.toContain("@");
      expect(dump).not.toContain(token);
      for (const { id } of ids.rows) expect(dump).not.toContain(id);
    });

    it("la base rechaza campañas con caracteres no permitidos y eventos fuera de la lista", async () => {
      const ins = (name: string, utm: string | null) =>
        su.query(
          `insert into academy.analytics_events (schema_version, event_name, emitter, environment, utm_source, utm_medium, utm_campaign)
           values (1, $1, 'client', 'ci', $2, $2, $2)`,
          [name, utm],
        );
      expect(await sqlState(ins("home_view", "ana@example.test"))).toBe("23514");
      expect(await sqlState(ins("roadmap_delivery_success", null))).toBe("23514");
      expect(await sqlState(ins("evento_inventado", null))).toBe("23514");
      expect(await sqlState(ins("home_view", "youtube"))).toBe("ok");
    });
  });

  describe("AN-09 · permisos mínimos", () => {
    it("la aplicación solo agrega eventos: no los lee, cambia ni borra, ni ve los totales", async () => {
      const app = await connect(fresh.appUrl);
      try {
        expect(
          await sqlState(app.query(`insert into academy.analytics_events (schema_version, event_name, emitter, environment) values (1, 'home_view', 'client', 'ci')`)),
        ).toBe("ok");
        expect(await sqlState(app.query(`select * from academy.analytics_events`))).toBe("42501");
        expect(await sqlState(app.query(`update academy.analytics_events set environment = 'production'`))).toBe("42501");
        expect(await sqlState(app.query(`delete from academy.analytics_events`))).toBe("42501");
        expect(await sqlState(app.query(`select * from academy.analytics_daily`))).toBe("42501");
        expect(await sqlState(app.query(`update academy.intent_attribution set utm_source = 'x'`))).toBe("42501");
      } finally {
        await app.end();
      }
    });

    it("reporte: lee eventos, totales y el estado de la cola; nada de personas, payloads ni escrituras", async () => {
      const rep = await connect(fresh.reportingUrl);
      try {
        expect(await sqlState(rep.query(`select count(*) from academy.analytics_events`))).toBe("ok");
        expect(await sqlState(rep.query(`select count(*) from academy.analytics_daily`))).toBe("ok");
        expect(await sqlState(rep.query(`select status, kind, attempts, updated_at from academy.outbox`))).toBe("ok");
        expect(await sqlState(rep.query(`select payload_encrypted from academy.outbox`))).toBe("42501");
        expect(await sqlState(rep.query(`select last_error from academy.outbox`))).toBe("42501");
        expect(await sqlState(rep.query(`select intent_id from academy.outbox`))).toBe("42501");
        for (const t of ["contacts", "intents", "consent_events", "verifications", "intent_attribution", "marketing_preferences"]) {
          expect(await sqlState(rep.query(`select 1 from academy.${t} limit 1`))).toBe("42501");
        }
        expect(
          await sqlState(rep.query(`insert into academy.analytics_events (schema_version, event_name, emitter, environment) values (1, 'home_view', 'client', 'production')`)),
        ).toBe("42501");
        expect(await sqlState(rep.query(`delete from academy.analytics_events`))).toBe("42501");
      } finally {
        await rep.end();
      }
    });

    it("retención: solo mueve y borra analítica; no ve personas ni la cola", async () => {
      const ret = await connect(fresh.retentionUrl);
      try {
        expect(await sqlState(ret.query(`delete from academy.analytics_events where false`))).toBe("ok");
        for (const t of ["contacts", "intents", "outbox", "consent_events", "intent_attribution"]) {
          expect(await sqlState(ret.query(`select 1 from academy.${t} limit 1`))).toBe("42501");
        }
        expect(
          await sqlState(ret.query(`insert into academy.analytics_events (schema_version, event_name, emitter, environment) values (1, 'home_view', 'client', 'production')`)),
        ).toBe("42501");
      } finally {
        await ret.end();
      }
    });
  });

  describe("retención y reporte", () => {
    async function seed(name: string, at: string, extra: Record<string, string | null> = {}) {
      await su.query(
        `insert into academy.analytics_events (schema_version, event_name, emitter, environment, occurred_at, cohort_date, utm_source, utm_medium, utm_campaign, utm_content)
         values (1, $1, 'server', $3, $2::timestamptz, $4::date, $5, $6, $7, $8)`,
        [name, at, extra.environment ?? "production", extra.cohort ?? null, extra.source ?? null, extra.source ? "organic_video" : null, extra.source ? "roadmap_claude_code_2027" : null, extra.content ?? null],
      );
    }
    const yt = { source: "youtube", content: "v01_description" };

    it("mueve lo vencido a totales diarios sin perder ni duplicar cuentas; una segunda pasada no hace nada", async () => {
      for (let i = 0; i < 3; i++) await seed("roadmap_request", "2026-10-05T15:00:00Z", yt);
      await seed("roadmap_email_confirmed", "2026-10-07T15:00:00Z", { ...yt, cohort: "2026-10-05" });
      await seed("roadmap_request", "2026-10-06T15:00:00Z", { environment: "ci" });
      await seed("home_view", new Date().toISOString());
      // Un total viejo de más de 12 meses se borra.
      await su.query(
        `insert into academy.analytics_daily (day, environment, schema_version, event_name, emitter, events) values ('2024-01-01', 'production', 1, 'home_view', 'client', 9)`,
      );

      const rep = await connect(fresh.reportingUrl);
      const report = async () => {
        const data = await fetchReportData(rep, "2026-10-05", "production");
        return buildWeeklyReport({ ...data, youtube: [], weeks: ["2026-10-05"], environment: "production" }).csv.find((r) => r.placement === "v01")!;
      };
      try {
        const before = await report();
        expect(before).toMatchObject({ roadmap_requests: "3", roadmap_confirmed: "1", roadmap_confirmation_rate: "0.333", cohort_status: "maduro" });

        const retDb = createDb(fresh.retentionUrl, { max: 2 });
        try {
          const [a, b] = await Promise.all([applyRetention(retDb), applyRetention(retDb)]);
          expect(a.movedEvents + b.movedEvents).toBe(5);
          expect(a.deletedDailyRows + b.deletedDailyRows).toBe(1);
          expect(await applyRetention(retDb)).toEqual({ movedEvents: 0, dailyRows: 0, deletedDailyRows: 0 });
        } finally {
          await retDb.end();
        }
        const left = await su.query(`select event_name from academy.analytics_events`);
        expect(left.rows).toEqual([{ event_name: "home_view" }]);
        const daily = await su.query(`select day::text, environment, event_name, events from academy.analytics_daily order by 1, 3`);
        expect(daily.rows).toEqual([
          { day: "2026-10-05", environment: "production", event_name: "roadmap_request", events: 3 },
          { day: "2026-10-06", environment: "ci", event_name: "roadmap_request", events: 1 },
          { day: "2026-10-07", environment: "production", event_name: "roadmap_email_confirmed", events: 1 },
        ]);
        expect(await report()).toEqual(before);
      } finally {
        await rep.end();
      }
    });

    it("semana local: el domingo 23:30 en Buenos Aires (lunes 02:30 UTC) cuenta en la semana anterior", async () => {
      await seed("roadmap_request", "2026-10-12T02:30:00Z", yt); // domingo 11/10 23:30 local
      await seed("roadmap_request", "2026-10-12T03:30:00Z", yt); // lunes 12/10 00:30 local
      const rep = await connect(fresh.reportingUrl);
      try {
        const data = await fetchReportData(rep, "2026-10-05", "production");
        const csv = buildWeeklyReport({ ...data, youtube: [], weeks: ["2026-10-05", "2026-10-12"], environment: "production" }).csv;
        expect(csv.filter((r) => r.placement === "total").map((r) => r.roadmap_requests)).toEqual(["1", "1"]);
      } finally {
        await rep.end();
      }
    });

    it("costo: bytes por evento en disco (para la estimación de cuota)", async () => {
      await su.query(
        `insert into academy.analytics_events (schema_version, event_name, emitter, environment, page_key, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
         select 1, 'roadmap_view', 'client', 'production', 'roadmap', 'youtube', 'organic_video', 'roadmap_claude_code_2027', 'legacy_agents_description', 'r00'
           from generate_series(1, 5000)`,
      );
      await su.query(`vacuum analyze academy.analytics_events`);
      const { rows } = await su.query<{ b: string }>(`select pg_total_relation_size('academy.analytics_events')::text as b`);
      const perEvent = Number(rows[0]!.b) / 5000;
      console.info(`analytics_events: ${perEvent.toFixed(0)} bytes por evento (tabla + índices, 5000 filas)`);
      expect(perEvent).toBeLessThan(400);
    });
  });

  describe("estado operativo", () => {
    it("informa la cola y avisa atrasos, fallos y cuota; sin datos de personas", async () => {
      await createIntent(db, SECRET, OPEN, input("ops@example.test"), LINKS, CTX);
      await su.query(`update academy.outbox set next_attempt_at = now() - interval '20 minutes'`);
      const rep = await connect(fresh.reportingUrl);
      try {
        const s = await readOpsStatus(rep, { sendLimitDay: 1, sendLimitMonth: 100, analyticsDay: 1 });
        expect(s.database).toBe("up");
        expect(s.outbox).toMatchObject({ pending: 1, staleProcessing: 0, failed24h: 0 });
        expect(s.outbox!.oldestPendingMinutes).toBeGreaterThanOrEqual(19);
        expect(s.alerts.some((a) => a.includes("atraso"))).toBe(true);
        expect(s.alerts.some((a) => a.includes("analítica"))).toBe(true);
        expect(JSON.stringify(s)).not.toContain("ops@example.test");
        await mail();
        const after = await readOpsStatus(rep, { sendLimitDay: 1, sendLimitMonth: 100, analyticsDay: 1000 });
        expect(after.outbox).toMatchObject({ pending: 0, acceptedToday: 1 });
        expect(after.alerts).toEqual(["Cuota diaria de correo al 100 %."]);
      } finally {
        await rep.end();
      }
    });
  });
});
