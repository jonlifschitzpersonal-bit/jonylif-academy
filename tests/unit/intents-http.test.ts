import { describe, expect, it, vi } from "vitest";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import type { Db } from "@/server/db/client";
import { parseServerEnv } from "@/server/env";
import type { CreateIntentInput, CreateIntentResult } from "@/server/intents/create";
import { handleCreateIntent, type IntentDeps } from "@/server/intents/http";
import { DELIVERY_ENV, FIXTURE_DELIVERY } from "../fixtures/delivery";

const ORIGIN = "http://localhost:3000";
const BASE_ENV = {
  CAPTURE_ENABLED: "true",
  DATABASE_URL: "postgres://academy_web:x@127.0.0.1:5432/db",
  RATE_LIMIT_SECRET: "k".repeat(40),
  OUTBOX_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
};
const KEY = "0f8b7c1e-3a2d-4c5b-9e6f-112233445566";
const BODY = { purpose: "waitlist_course", email: "ana@example.test", marketing: false, notice_version: CAPTURE_NOTICE_VERSION };

function deps(over: Partial<IntentDeps> & { envVars?: Record<string, string> } = {}) {
  const create = vi.fn<(db: Db, secret: string, limits: unknown, input: CreateIntentInput, links: unknown) => Promise<CreateIntentResult>>(
    async () => ({ kind: "accepted", replay: false }),
  );
  const log = vi.fn();
  const d: IntentDeps = {
    env: () => parseServerEnv({ ...BASE_ENV, ...over.envVars }),
    db: () => ({}) as Db,
    create,
    roadmapDelivery: FIXTURE_DELIVERY,
    log,
    ...over,
  };
  return { d, create, log };
}

function req(body: unknown = BODY, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/intents`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", "idempotency-key": KEY, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function call(r: Request, d: IntentDeps) {
  const res = await handleCreateIntent(r, d);
  return { status: res.status, body: await res.json(), headers: res.headers };
}

describe("POST /api/intents — validación en servidor (BE-03)", () => {
  it("acepta una solicitud válida con 202 neutral y no-store, y pasa el correo normalizado", async () => {
    const { d, create } = deps();
    const r = await call(req({ ...BODY, email: "  Ana@EXAMPLE.test " }), d);
    expect(r).toMatchObject({ status: 202, body: { status: "accepted_pending" } });
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(create.mock.calls[0]![3]).toMatchObject({
      email: "Ana@example.test",
      emailKey: "ana@example.test",
      idempotencyKey: KEY,
      clientIp: null,
      purpose: "waitlist_course",
    });
  });

  it("DEV-12: con novedades apagadas, una casilla marcada no se registra; encendidas, pasa el pedido", async () => {
    const off = deps();
    await call(req({ ...BODY, marketing: true }), off.d);
    expect(off.create.mock.calls[0]![3].marketing).toBe(false);
    const on = deps({ envVars: { MARKETING_ENABLED: "true" } });
    await call(req({ ...BODY, marketing: true }), on.d);
    expect(on.create.mock.calls[0]![3].marketing).toBe(true);
    await call(req({ ...BODY, marketing: false }), on.d);
    expect(on.create.mock.calls[1]![3].marketing).toBe(false);
  });

  it("una repetición devuelve exactamente la misma respuesta que el alta", async () => {
    const { d } = deps({ create: async () => ({ kind: "accepted", replay: true }) });
    expect(await call(req(), d)).toMatchObject({ status: 202, body: { status: "accepted_pending" } });
  });

  it("captación apagada (por defecto): 503 sin tocar la base", async () => {
    const { d, create } = deps({ env: () => parseServerEnv({}) });
    expect((await call(req(), d)).status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it("configuración inválida: 503 y registro sin valores", async () => {
    const { d, log } = deps({ env: () => parseServerEnv({ CAPTURE_ENABLED: "true" }) });
    expect(await call(req(), d)).toMatchObject({ status: 503, body: { error: "unavailable" } });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/postgres|@/);
  });

  it("roadmap: exige la entrega abierta (flag, almacenamiento y entrega aprobada en el manifiesto)", async () => {
    const body = { ...BODY, purpose: "roadmap_delivery" };
    expect((await call(req(body), deps().d)).status).toBe(503);
    // Flag sin almacenamiento: la configuración es inválida y falla cerrado.
    expect((await call(req(body), deps({ envVars: { ROADMAP_DELIVERY_ENABLED: "true" } }).d)).status).toBe(503);
    // Sin entrega aprobada (R00 no publicado o sin aprobación de descarga).
    expect((await call(req(body), deps({ envVars: DELIVERY_ENV, roadmapDelivery: null }).d)).status).toBe(503);
    expect((await call(req(body), deps({ envVars: DELIVERY_ENV }).d)).status).toBe(202);
  });

  it("origen distinto o ausente: 403", async () => {
    const { d, create } = deps();
    expect((await call(req(BODY, { origin: "https://malicioso.example" }), d)).status).toBe(403);
    const noOrigin = req();
    noOrigin.headers.delete("origin");
    expect((await call(noOrigin, d)).status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });

  it("tipo de contenido distinto de JSON: 415", async () => {
    expect((await call(req("email=ana%40example.test", { "content-type": "application/x-www-form-urlencoded" }), deps().d)).status).toBe(
      415,
    );
    expect((await call(req(BODY, { "content-type": "text/plain" }), deps().d)).status).toBe(415);
  });

  it("clave de idempotencia ausente o con formato inválido: 400", async () => {
    for (const k of ["", "corta", "a".repeat(129), "con espacios y más caracteres"]) {
      expect((await call(req(BODY, { "idempotency-key": k }), deps().d)).status).toBe(400);
    }
  });

  it("cuerpo excesivo: 413, aunque no declare content-length", async () => {
    const big = JSON.stringify({ ...BODY, email: "a".repeat(5000) });
    expect((await call(req(big), deps().d)).status).toBe(413);
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(big));
        c.close();
      },
    });
    const chunked = new Request(`${ORIGIN}/api/intents`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", "idempotency-key": KEY },
      body: stream,
      duplex: "half",
    } as RequestInit);
    expect((await call(chunked, deps().d)).status).toBe(413);
  });

  it("JSON roto, campos de más, tipos incorrectos o propósito no permitido: 400 sin detalles internos", async () => {
    const cases: unknown[] = [
      "{no es json",
      "",
      [],
      { ...BODY, extra: 1 },
      { ...BODY, name: "Ana" },
      { ...BODY, marketing: "true" },
      { ...BODY, email: 42 },
      { ...BODY, purpose: "marketing" },
      { ...BODY, purpose: "admin" },
      { purpose: "waitlist_course", email: "ana@example.test" },
      // JSON.parse crea "__proto__" como clave propia: el esquema estricto la rechaza.
      JSON.stringify(BODY).replace(/}$/, ',"__proto__":{"marketing":true}}'),
    ];
    for (const c of cases) {
      const r = await call(req(c), deps().d);
      expect(r.status, JSON.stringify(c)).toBe(400);
      expect(r.body).toEqual({ error: "invalid_request" });
    }
  });

  it("UTF-8 inválido: 400/413 sin llegar a la base", async () => {
    const { d, create } = deps();
    const bad = new Request(`${ORIGIN}/api/intents`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json", "idempotency-key": KEY },
      body: new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]),
    });
    expect([400, 413]).toContain((await call(bad, d)).status);
    expect(create).not.toHaveBeenCalled();
  });

  it("correo inválido: 422 con el motivo del campo", async () => {
    const cases: [string, string][] = [
      ["", "empty"],
      ["sin-arroba", "format"],
      ["a@b", "format"],
      ["ana@exämple.test", "unsupported"],
      ['"ana"@example.test', "unsupported"],
      ["ana@[127.0.0.1]", "unsupported"],
      ["x".repeat(250) + "@e.test", "too_long"],
      ["ana@example.test' or 1=1--", "format"],
    ];
    for (const [email, reason] of cases) {
      const r = await call(req({ ...BODY, email }), deps().d);
      expect(r, email).toMatchObject({ status: 422, body: { error: "validation", fields: { email: reason } } });
    }
  });

  it("versión del aviso distinta de la del servidor: 422 notice_outdated, sin registrar", async () => {
    const { d, create } = deps();
    expect(await call(req({ ...BODY, notice_version: "v-inventada" }), d)).toMatchObject({
      status: 422,
      body: { error: "notice_outdated" },
    });
    expect(create).not.toHaveBeenCalled();
  });

  it("conflicto de idempotencia: 409; límite: 429 con Retry-After", async () => {
    expect(
      await call(req(), deps({ create: async () => ({ kind: "idempotency_conflict" }) }).d),
    ).toMatchObject({ status: 409, body: { error: "idempotency_conflict" } });
    const r = await call(req(), deps({ create: async () => ({ kind: "rate_limited", retryAfter: 120 }) }).d);
    expect(r).toMatchObject({ status: 429, body: { error: "rate_limited", retry_after: 120 } });
    expect(r.headers.get("retry-after")).toBe("120");
  });

  it("BE-10/BE-19: error de base → 503 genérico; el registro solo lleva el código SQLSTATE", async () => {
    const { d, log } = deps({
      create: async () => {
        throw Object.assign(new Error('duplicate key (email_key)=(ana@example.test)'), { code: "23505" });
      },
    });
    const r = await call(req(), d);
    expect(r).toMatchObject({ status: 503, body: { error: "unavailable" } });
    expect(log).toHaveBeenCalledWith("intents.db_error", { code: "23505" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("example.test");
  });

  it("IP solo desde la cabecera del proxy configurado; nunca desde X-Forwarded-For enviado por el cliente", async () => {
    const plain = deps();
    await call(req(BODY, { "x-forwarded-for": "198.51.100.1", "x-real-ip": "198.51.100.2" }), plain.d);
    expect(plain.create.mock.calls[0]![3].clientIp).toBeNull();

    const proxied = deps({ envVars: { TRUSTED_IP_HEADER: "x-real-ip" } });
    await call(req(BODY, { "x-real-ip": "198.51.100.2" }), proxied.d);
    expect(proxied.create.mock.calls[0]![3].clientIp).toBe("198.51.100.2");

    const garbage = deps({ envVars: { TRUSTED_IP_HEADER: "x-real-ip" } });
    await call(req(BODY, { "x-real-ip": "no-es-ip" }), garbage.d);
    expect(garbage.create.mock.calls[0]![3].clientIp).toBeNull();
    expect(garbage.log).toHaveBeenCalledWith("intents.client_ip_missing");
  });
});
