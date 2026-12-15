import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eventBody } from "@/components/analytics/send";
import {
  ACTIVE_EVENTS,
  ANALYTICS_SCHEMA_VERSION,
  CLIENT_EVENTS,
  clientEventSchema,
  EVENTS,
  eventShapeOk,
  PAGE_KEYS,
  SERVER_EVENTS,
} from "@/domain/analytics/events";

const migration = readFileSync("db/migrations/0003_analitica.sql", "utf8");
const listIn = (column: string) => {
  const m = new RegExp(`${column}\\s+text[^\\n]*check \\(${column} in \\(([^)]*)\\)`, "s").exec(migration);
  return [...(m?.[1] ?? "").matchAll(/'([a-z_]+)'/g)].map((x) => x[1]).sort();
};

const YT = "?utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027&utm_content=v01_description";

// AN-01: diccionario versionado, lista permitida, sin PII ni propiedades arbitrarias.
describe("AN-01 · diccionario de eventos", () => {
  it("contiene los 17 eventos heredados de S04/P01/P03, con estado", () => {
    expect(Object.keys(EVENTS)).toHaveLength(17);
    expect(EVENTS.roadmap_delivery_success.status).toBe("na");
    expect(EVENTS.roadmap_download_success.status).toBe("na");
    expect(EVENTS.roadmap_feedback_submit.status).toBe("future");
    expect(ACTIVE_EVENTS).toHaveLength(14);
  });

  it("la base acepta exactamente los eventos activos y las páginas del diccionario", () => {
    expect(listIn("event_name")).toEqual([...ACTIVE_EVENTS].sort());
    expect(listIn("page_key")).toEqual([...PAGE_KEYS].sort());
  });

  it("el navegador nunca declara altas, confirmaciones, entregas ni consentimientos", () => {
    expect(CLIENT_EVENTS.every((n) => n.endsWith("_view") || n.endsWith("_click"))).toBe(true);
    for (const n of ["waitlist_signup_requested", "waitlist_signup_confirmed", "roadmap_request", "roadmap_email_confirmed", "marketing_opt_in", "roadmap_guide_open"]) {
      expect(SERVER_EVENTS).toContain(n);
      expect(clientEventSchema.safeParse({ v: 1, name: n, page: "roadmap" }).success).toBe(false);
    }
  });

  it("el cuerpo es estricto: un campo no documentado, un pathname o un correo invalidan el evento", () => {
    const ok = { v: ANALYTICS_SCHEMA_VERSION, name: "home_view", page: "home" };
    expect(clientEventSchema.safeParse(ok).success).toBe(true);
    for (const extra of [{ email: "ana@example.test" }, { path: "/confirmar#t" }, { referrer: "x" }, { session: "s" }, { environment: "production" }, { occurred_at: "2026-01-01" }]) {
      expect(clientEventSchema.safeParse({ ...ok, ...extra }).success).toBe(false);
    }
    expect(clientEventSchema.safeParse({ ...ok, v: 2 }).success).toBe(false);
    expect(clientEventSchema.safeParse({ ...ok, page: "/" }).success).toBe(false);
    expect(clientEventSchema.safeParse({ ...ok, campaign: { source: "ana@example.test", medium: "x", campaign: "y" } }).success).toBe(false);
    expect(clientEventSchema.safeParse({ ...ok, campaign: { source: "youtube", medium: "organic_video", campaign: "c", extra: "x" } }).success).toBe(false);
  });

  it("página y recurso tienen que corresponder al evento", () => {
    expect(eventShapeOk({ name: "home_view", page: "home" })).toBe(true);
    expect(eventShapeOk({ name: "home_view", page: "course" })).toBe(false);
    expect(eventShapeOk({ name: "resource_view", page: "resource_detail" })).toBe(false);
    expect(eventShapeOk({ name: "resource_view", page: "resource_detail", resource: { id: "R03", version: "1.0.0" } })).toBe(true);
    expect(eventShapeOk({ name: "home_view", page: "home", resource: { id: "R03", version: "1.0.0" } })).toBe(false);
  });
});

describe("AN-03/06 · cuerpo que envía el navegador", () => {
  it("las vistas llevan solo la campaña registrada de la URL; los clics, ninguna", () => {
    expect(eventBody({ name: "roadmap_view", page: "roadmap", resource: { id: "R00", version: "1.0.0" } }, YT)).toEqual({
      v: 1,
      name: "roadmap_view",
      page: "roadmap",
      resource: { id: "R00", version: "1.0.0" },
      campaign: { source: "youtube", medium: "organic_video", campaign: "roadmap_claude_code_2027", content: "v01_description" },
    });
    expect(eventBody({ name: "home_view", page: "home" }, "?utm_source=spam&email=ana@example.test")).toEqual({ v: 1, name: "home_view", page: "home" });
    expect(eventBody({ name: "roadmap_download_click", page: "roadmap_delivery", resource: { id: "R00", version: "1.0.0" } }, YT)).not.toHaveProperty(
      "campaign",
    );
  });

  it("todo cuerpo armado pasa el esquema del servidor", () => {
    expect(clientEventSchema.safeParse(eventBody({ name: "course_view", page: "course" }, YT)).success).toBe(true);
  });
});
