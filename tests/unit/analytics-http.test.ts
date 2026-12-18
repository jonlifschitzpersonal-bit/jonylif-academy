import { describe, expect, it, vi } from "vitest";
import type { Delivery } from "@/domain/catalog/delivery";
import type { PublicCatalog } from "@/domain/catalog/schema";
import { handleClientEvent, type EventDeps } from "@/server/analytics/http";
import type { Db } from "@/server/db/client";
import { parseServerEnv } from "@/server/env";

const ORIGIN = "http://localhost:3000";
const ON = {
  ANALYTICS_ENABLED: "true",
  DATABASE_URL: "postgres://academy_web:x@127.0.0.1:5432/db",
  RATE_LIMIT_SECRET: "k".repeat(40),
};

const KIT = { id: "R03", version: "1.0.0", downloads: [{ href: "/descargas/r03/1.0.0/kit.zip" }] };
const CATALOG = { schema_version: 1, resources: [KIT, { id: "R00", version: "0.9.0", downloads: [] }] } as unknown as PublicCatalog;
const DELIVERY = { id: "R00", version: "0.9.0" } as unknown as Delivery;

/** Base falsa: registra las consultas; el contador de frecuencia devuelve `count`. */
function fakeDb(count = 1, fail?: string) {
  const queries: { sql: string; params: unknown[] }[] = [];
  const client = {
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      queries.push({ sql, params });
      if (fail && sql.includes(fail)) throw Object.assign(new Error("x"), { code: "42501" });
      if (sql.includes("academy.rate_limits")) return { rows: [{ count, retry_after: 30 }] };
      return { rows: [], rowCount: 1 };
    }),
    release: vi.fn(),
  };
  return { db: { connect: async () => client } as unknown as Db, queries };
}

function deps(envVars: Record<string, string> = ON, db = fakeDb()) {
  const log = vi.fn();
  const d: EventDeps = {
    env: () => parseServerEnv(envVars),
    db: () => db.db,
    catalog: CATALOG,
    roadmapDelivery: DELIVERY,
    log,
  };
  return { d, log, queries: db.queries };
}

const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/events`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const inserts = (q: { sql: string; params: unknown[] }[]) => q.filter((x) => x.sql.includes("insert into academy.analytics_events"));

describe("AN-02 · apagado por defecto", () => {
  it("sin ANALYTICS_ENABLED responde 503 y no toca la base", async () => {
    const { d, queries } = deps({});
    const res = await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }), d);
    expect(res.status).toBe(503);
    expect(queries).toEqual([]);
  });

  it("en producción, sin un aviso de privacidad que cubra la analítica (la v1 no la cubre), sigue cerrado", async () => {
    const { d, queries } = deps({ ...ON, APP_ENV: "production", APP_ORIGIN: "https://academia.example", EMAIL_MODE: "fake" });
    expect((await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }, { origin: "https://academia.example" }), d)).status).toBe(503);
    expect(queries).toEqual([]);
  });

  it("ANALYTICS_ENABLED sin base o sin clave es configuración inválida", () => {
    expect(() => parseServerEnv({ ANALYTICS_ENABLED: "true" })).toThrow(/ANALYTICS_ENABLED/);
    expect(() => parseServerEnv({ ANALYTICS_ENABLED: "true", DATABASE_URL: ON.DATABASE_URL, RATE_LIMIT_SECRET: "corta" })).toThrow(/ANALYTICS_ENABLED/);
  });
});

describe("AN-01/09 · POST /api/events", () => {
  it("registra un evento válido con 204 y fija entorno, emisor y versión en el servidor", async () => {
    const { d, queries } = deps();
    const res = await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }), d);
    expect(res.status).toBe(204);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const [ins] = inserts(queries);
    expect(ins!.params.slice(0, 5)).toEqual([1, "home_view", "client", "local", "home"]);
    // Sin campaña, sin recurso, sin cohorte.
    expect(ins!.params.slice(6)).toEqual([null, null, null, null, null, null, null, null]);
  });

  it("vuelve a filtrar la campaña: lo desconocido queda sin campaña", async () => {
    const { d, queries } = deps();
    const campaign = { source: "youtube", medium: "organic_video", campaign: "otra_campania" };
    expect((await handleClientEvent(req({ v: 1, name: "course_view", page: "course", campaign }), d)).status).toBe(204);
    expect(inserts(queries)[0]!.params.slice(9)).toEqual([null, null, null, null, null]);
  });

  it.each([
    ["otro origen", { v: 1, name: "home_view", page: "home" }, { origin: "https://evil.example" }, 403],
    ["sin JSON", { v: 1, name: "home_view", page: "home" }, { "content-type": "text/plain" }, 415],
    ["cuerpo ilegible", "{", {}, 400],
    ["cuerpo grande", { v: 1, name: "home_view", page: "home", pad: "x".repeat(2000) }, {}, 413],
    ["evento de negocio", { v: 1, name: "roadmap_request", page: "roadmap" }, {}, 400],
    ["página que no corresponde", { v: 1, name: "home_view", page: "course" }, {}, 400],
    ["recurso no publicado", { v: 1, name: "resource_view", page: "resource_detail", resource: { id: "R07", version: "1.0.0" } }, {}, 400],
    ["versión vieja", { v: 1, name: "resource_view", page: "resource_detail", resource: { id: "R03", version: "0.1.0" } }, {}, 400],
    ["R00 como ficha", { v: 1, name: "resource_view", page: "resource_detail", resource: { id: "R00", version: "0.9.0" } }, {}, 400],
    ["PDF sin entrega vigente en esa versión", { v: 1, name: "roadmap_download_click", page: "roadmap_delivery", resource: { id: "R00", version: "0.8.0" } }, {}, 400],
    ["campo extra", { v: 1, name: "home_view", page: "home", email: "ana@example.test" }, {}, 400],
  ])("rechaza %s sin escribir", async (_label, body, headers, status) => {
    const { d, queries } = deps();
    expect((await handleClientEvent(req(body, headers as Record<string, string>), d)).status).toBe(status);
    expect(inserts(queries)).toEqual([]);
  });

  it("acepta recurso publicado, clic de kit con descarga y PDF de la entrega vigente", async () => {
    const { d, queries } = deps();
    for (const body of [
      { v: 1, name: "resource_view", page: "resource_detail", resource: { id: "R03", version: "1.0.0" } },
      { v: 1, name: "resource_download_click", page: "resource_detail", resource: { id: "R03", version: "1.0.0" } },
      { v: 1, name: "roadmap_view", page: "roadmap", resource: { id: "R00", version: "0.9.0" } },
      { v: 1, name: "roadmap_download_click", page: "roadmap_delivery", resource: { id: "R00", version: "0.9.0" } },
    ]) {
      expect((await handleClientEvent(req(body), d)).status).toBe(204);
    }
    expect(inserts(queries)).toHaveLength(4);
  });

  it("tope superado: 429 con Retry-After y sin evento", async () => {
    const { d, queries, log } = deps(ON, fakeDb(999_999));
    const res = await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }), d);
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("30");
    expect(inserts(queries)).toEqual([]);
    expect(log).toHaveBeenCalledWith("events.rate_limited");
  });

  it("con proxy de confianza suma un tope por origen; la IP nunca se guarda en claro", async () => {
    const { d, queries } = deps({ ...ON, TRUSTED_IP_HEADER: "x-real-ip" });
    await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }, { "x-real-ip": "203.0.113.9" }), d);
    const rate = queries.filter((q) => q.sql.includes("academy.rate_limits"));
    expect(rate).toHaveLength(2);
    expect(JSON.stringify(queries.map((q) => q.params))).not.toContain("203.0.113.9");
  });

  it("AN-10: si la escritura del evento falla, responde 204 igual y lo registra solo con un código", async () => {
    const { d, log } = deps(ON, fakeDb(1, "insert into academy.analytics_events"));
    expect((await handleClientEvent(req({ v: 1, name: "home_view", page: "home" }), d)).status).toBe(204);
    expect(log).toHaveBeenCalledWith("analytics.record_failed", { code: "42501" });
  });
});
