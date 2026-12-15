import { describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { parseServerEnv } from "@/server/env";
import { handleResend, type IntentDeps } from "@/server/intents/http";
import type { ResendInput, ResendResult } from "@/server/intents/resend";
import type { ConfirmInput, ConfirmResult } from "@/server/verification/confirm";
import { handleConfirm, type ConfirmDeps } from "@/server/verification/http";
import type { LinkPolicy } from "@/server/verification/issue";
import { handlePreferences, type PreferencesDeps } from "@/server/marketing/http";
import type { UnsubscribeInput, UnsubscribeResult } from "@/server/marketing/unsubscribe";
import type { SessionPolicy } from "@/server/delivery/access";

const ORIGIN = "http://localhost:3000";
const ENV = {
  CAPTURE_ENABLED: "true",
  DATABASE_URL: "postgres://academy_web:x@127.0.0.1:5432/db",
  RATE_LIMIT_SECRET: "k".repeat(40),
  OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 3).toString("base64"),
};
const KEY = "0f8b7c1e-3a2d-4c5b-9e6f-112233445566";
const TOKEN = "Zm9v".repeat(10) + "YmE";

async function call(p: Promise<Response>) {
  const r = await p;
  return { status: r.status, headers: r.headers, body: await r.json() };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/intents/resend (DEV-10)", () => {
  function deps(over: Partial<IntentDeps> & { envVars?: Record<string, string> } = {}) {
    const resend = vi.fn<(db: Db, s: string, l: unknown, i: ResendInput, links: unknown) => Promise<ResendResult>>(
      async () => ({ kind: "accepted", replay: false }),
    );
    const log = vi.fn();
    const d: IntentDeps = {
      env: () => parseServerEnv({ ...ENV, ...over.envVars }),
      db: () => ({}) as Db,
      resend,
      roadmapDelivery: null,
      log,
      ...over,
    };
    return { d, resend, log };
  }
  const req = (body: unknown = { purpose: "waitlist_course", email: "Ana@Example.TEST" }, h: Record<string, string> = {}) =>
    post("/api/intents/resend", body, { "idempotency-key": KEY, ...h });

  it("202 neutral; pasa solo la clave de deduplicación del correo, nunca el correo", async () => {
    const { d, resend } = deps();
    const r = await call(handleResend(req(), d));
    expect(r).toMatchObject({ status: 202, body: { status: "accepted_pending" } });
    expect(r.headers.get("cache-control")).toBe("no-store");
    const input = resend.mock.calls[0]![3];
    expect(input).toEqual({ purpose: "waitlist_course", emailKey: "ana@example.test", idempotencyKey: KEY, clientIp: null });
    const limits = resend.mock.calls[0]![2];
    expect(limits).toEqual({ perOrigin10min: 10, perEmailHour: 5, globalDay: 20 });
  });

  it("con la captación apagada o el propósito cerrado: 503 sin tocar la base", async () => {
    const off = deps({ env: () => parseServerEnv({}) });
    expect((await call(handleResend(req(), off.d))).status).toBe(503);
    const roadmap = deps();
    expect((await call(handleResend(req({ purpose: "roadmap_delivery", email: "a@example.test" }), roadmap.d))).status).toBe(503);
    expect(off.resend).not.toHaveBeenCalled();
    expect(roadmap.resend).not.toHaveBeenCalled();
  });

  it("valida igual que el alta: origen, tipo, clave, esquema estricto, correo", async () => {
    const { d, resend } = deps();
    expect((await call(handleResend(req(undefined, { origin: "https://otro.example" }), d))).status).toBe(403);
    expect((await call(handleResend(req(undefined, { "content-type": "text/plain" }), d))).status).toBe(415);
    expect((await call(handleResend(req(undefined, { "idempotency-key": "corta" }), d))).status).toBe(400);
    expect((await call(handleResend(req({ purpose: "marketing", email: "a@example.test" }), d))).status).toBe(400);
    expect((await call(handleResend(req({ purpose: "waitlist_course", email: "a@example.test", marketing: true }), d))).status).toBe(400);
    expect(await call(handleResend(req({ purpose: "waitlist_course", email: "sin-arroba" }), d))).toMatchObject({
      status: 422,
      body: { error: "validation", fields: { email: "format" } },
    });
    expect(resend).not.toHaveBeenCalled();
  });

  it("429 con Retry-After, 409 por clave reutilizada y 503 si la base falla (sin datos en el registro)", async () => {
    const limited = deps({ resend: async () => ({ kind: "rate_limited", retryAfter: 60 }) });
    const r = await call(handleResend(req(), limited.d));
    expect(r.status).toBe(429);
    expect(r.headers.get("retry-after")).toBe("60");
    expect((await call(handleResend(req(), deps({ resend: async () => ({ kind: "idempotency_conflict" }) }).d))).status).toBe(409);
    const down = deps({
      resend: async () => {
        throw Object.assign(new Error("connect ECONNREFUSED ana@example.test"), { code: "ECONNREFUSED" });
      },
    });
    expect((await call(handleResend(req(), down.d))).status).toBe(503);
    expect(down.log).toHaveBeenCalledWith("resend.db_error", { code: "unknown" });
    expect(JSON.stringify(down.log.mock.calls)).not.toContain("example.test");
  });
});

describe("POST /api/confirm (DEV-10)", () => {
  function deps(over: Partial<ConfirmDeps> & { envVars?: Record<string, string> } = {}) {
    const confirm = vi.fn<
      (db: Db, s: string, l: number, i: ConfirmInput, delivery: SessionPolicy | null, marketing: LinkPolicy | null) => Promise<ConfirmResult>
    >(
      async (_db, _s, _l, i) => ({ kind: "confirmed", purpose: i.purpose, session: null }),
    );
    const log = vi.fn();
    const d: ConfirmDeps = {
      env: () => parseServerEnv({ ...ENV, ...over.envVars }),
      db: () => ({}) as Db,
      confirm,
      roadmapDelivery: null,
      log,
      ...over,
    };
    return { d, confirm, log };
  }
  const req = (body: unknown = { token: TOKEN, purpose: "waitlist_course" }, h: Record<string, string> = {}) =>
    post("/api/confirm", body, h);

  it("200 confirmado solo tras la transacción; no-store y sin el token en la respuesta", async () => {
    const { d, confirm } = deps();
    const r = await call(handleConfirm(req(), d));
    expect(r).toMatchObject({ status: 200, body: { status: "confirmed", purpose: "waitlist_course" } });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(r.body)).not.toContain(TOKEN);
    expect(confirm.mock.calls[0]![3]).toEqual({ token: TOKEN, purpose: "waitlist_course", clientIp: null });
  });

  it("credencial no válida → 410 neutral; token con forma inválida también 410 sin tocar la base", async () => {
    const invalid = deps({ confirm: async () => ({ kind: "invalid" }) });
    expect(await call(handleConfirm(req(), invalid.d))).toMatchObject({ status: 410, body: { error: "link_invalid" } });
    const { d, confirm } = deps();
    for (const token of ["", "corto", `${TOKEN}x`, TOKEN.replace("Z", "+")]) {
      expect((await call(handleConfirm(req({ token, purpose: "waitlist_course" }), d))).status).toBe(410);
    }
    expect(confirm).not.toHaveBeenCalled();
  });

  it("CSRF y entrada estricta: otro origen 403, sin origen 403, formulario 415, campos de más 400, propósito desconocido 400", async () => {
    const { d, confirm } = deps();
    expect((await call(handleConfirm(req(undefined, { origin: "https://atacante.example" }), d))).status).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/confirm`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: TOKEN, purpose: "waitlist_course" }),
    });
    expect((await call(handleConfirm(noOrigin, d))).status).toBe(403);
    expect((await call(handleConfirm(req(`token=${TOKEN}`, { "content-type": "application/x-www-form-urlencoded" }), d))).status).toBe(415);
    expect((await call(handleConfirm(req({ token: TOKEN, purpose: "waitlist_course", email: "a@example.test" }), d))).status).toBe(400);
    expect((await call(handleConfirm(req({ token: TOKEN, purpose: "newsletter" }), d))).status).toBe(400);
    expect((await call(handleConfirm(req({ token: TOKEN, purpose: "waitlist_course", action: "unsubscribe" }), d))).status).toBe(400);
    expect((await call(handleConfirm(req("x".repeat(600)), d))).status).toBe(413);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("novedades (DEV-12): con MARKETING_ENABLED apagado 503 sin tocar la base; encendido confirma con su política", async () => {
    const off = deps();
    expect((await call(handleConfirm(req({ token: TOKEN, purpose: "marketing" }), off.d))).status).toBe(503);
    expect(off.confirm).not.toHaveBeenCalled();
    // Curso con novedades apagadas: no se pasa política de novedades (no se emite su correo).
    await call(handleConfirm(req(), off.d));
    expect(off.confirm.mock.calls[0]![5]).toBeNull();

    const on = deps({ envVars: { MARKETING_ENABLED: "true" } });
    expect(await call(handleConfirm(req({ token: TOKEN, purpose: "marketing" }), on.d))).toMatchObject({
      status: 200,
      body: { status: "confirmed", purpose: "marketing" },
    });
    expect(on.confirm.mock.calls[0]![5]).toMatchObject({ ttlMinutes: 30, unsubscribeDays: 365 });
  });

  it("propósito cerrado o captación apagada: 503", async () => {
    expect((await call(handleConfirm(req({ token: TOKEN, purpose: "roadmap_delivery" }), deps().d))).status).toBe(503);
    expect((await call(handleConfirm(req(), deps({ env: () => parseServerEnv({}) }).d))).status).toBe(503);
  });

  it("IP solo del proxy configurado; 429 con Retry-After; base caída 503 sin token en el registro", async () => {
    const proxied = deps({ envVars: { TRUSTED_IP_HEADER: "x-real-ip" } });
    await call(handleConfirm(req(undefined, { "x-real-ip": "198.51.100.7", "x-forwarded-for": "203.0.113.1" }), proxied.d));
    expect(proxied.confirm.mock.calls[0]![3].clientIp).toBe("198.51.100.7");
    const limited = await call(handleConfirm(req(), deps({ confirm: async () => ({ kind: "rate_limited", retryAfter: 30 }) }).d));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("30");
    const down = deps({
      confirm: async () => {
        throw Object.assign(new Error(`fallo ${TOKEN}`), { code: "57P01" });
      },
    });
    expect((await call(handleConfirm(req(), down.d))).status).toBe(503);
    expect(down.log).toHaveBeenCalledWith("confirm.db_error", { code: "57P01" });
    expect(JSON.stringify(down.log.mock.calls)).not.toContain(TOKEN);
  });
});

describe("POST /api/preferences — baja de novedades (DEV-12)", () => {
  function deps(over: Partial<PreferencesDeps> & { envVars?: Record<string, string | undefined> } = {}) {
    const unsubscribe = vi.fn<(db: Db, s: string, l: number, i: UnsubscribeInput) => Promise<UnsubscribeResult>>(async () => ({
      kind: "unsubscribed",
    }));
    const log = vi.fn();
    const d: PreferencesDeps = {
      env: () => parseServerEnv({ ...ENV, ...over.envVars }),
      db: () => ({}) as Db,
      unsubscribe,
      log,
      ...over,
    };
    return { d, unsubscribe, log };
  }
  const req = (body: unknown = { token: TOKEN, action: "unsubscribe" }, h: Record<string, string> = {}) => post("/api/preferences", body, h);

  it("200 «unsubscribed» solo tras la transacción, con la versión del aviso del servidor; no-store y sin la credencial", async () => {
    const { d, unsubscribe } = deps();
    const r = await call(handlePreferences(req(), d));
    expect(r).toEqual({ status: 200, headers: expect.anything(), body: { status: "unsubscribed" } });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(r.body)).not.toContain(TOKEN);
    expect(unsubscribe.mock.calls[0]![2]).toBe(30);
    expect(unsubscribe.mock.calls[0]![3]).toMatchObject({ token: TOKEN, clientIp: null });
    expect(unsubscribe.mock.calls[0]![3].noticeVersion).toMatch(/\S/);
  });

  it("funciona con la captación y las novedades apagadas; sin base, 503", async () => {
    const closed = deps({ envVars: { CAPTURE_ENABLED: "false", MARKETING_ENABLED: "false", OUTBOX_ENCRYPTION_KEY: undefined } });
    expect((await call(handlePreferences(req(), closed.d))).status).toBe(200);
    const noDb = deps({ env: () => parseServerEnv({}) });
    expect((await call(handlePreferences(req(), noDb.d))).status).toBe(503);
    expect(noDb.unsubscribe).not.toHaveBeenCalled();
  });

  it("credencial inválida o con forma inválida → 410; entrada estricta, CSRF y GET no permitido por la ruta", async () => {
    expect(await call(handlePreferences(req(), deps({ unsubscribe: async () => ({ kind: "invalid" }) }).d))).toMatchObject({
      status: 410,
      body: { error: "link_invalid" },
    });
    const { d, unsubscribe } = deps();
    for (const token of ["", "corto", `${TOKEN}x`]) {
      expect((await call(handlePreferences(req({ token, action: "unsubscribe" }), d))).status).toBe(410);
    }
    expect((await call(handlePreferences(req(undefined, { origin: "https://atacante.example" }), d))).status).toBe(403);
    expect((await call(handlePreferences(req(`token=${TOKEN}`, { "content-type": "application/x-www-form-urlencoded" }), d))).status).toBe(415);
    expect((await call(handlePreferences(req({ token: TOKEN, action: "subscribe" }), d))).status).toBe(400);
    expect((await call(handlePreferences(req({ token: TOKEN }), d))).status).toBe(400);
    expect((await call(handlePreferences(req({ token: TOKEN, action: "unsubscribe", email: "a@example.test" }), d))).status).toBe(400);
    expect((await call(handlePreferences(req("x".repeat(600)), d))).status).toBe(413);
    expect(unsubscribe).not.toHaveBeenCalled();
  });

  it("429 con Retry-After; base caída 503 sin la credencial en el registro", async () => {
    const limited = await call(handlePreferences(req(), deps({ unsubscribe: async () => ({ kind: "rate_limited", retryAfter: 45 }) }).d));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("45");
    const down = deps({
      unsubscribe: async () => {
        throw Object.assign(new Error(`fallo ${TOKEN}`), { code: "57P01" });
      },
    });
    expect((await call(handlePreferences(req(), down.d))).status).toBe(503);
    expect(down.log).toHaveBeenCalledWith("preferences.db_error", { code: "57P01" });
    expect(JSON.stringify(down.log.mock.calls)).not.toContain(TOKEN);
  });
});
