import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { confirmLink } from "@/domain/verification/link";
import { createFakeSender } from "@/server/email/fake";
import { createResendSender } from "@/server/email/resend";
import { marketingConfirmationEmail, verificationEmail } from "@/server/email/templates";
import type { EmailMessage } from "@/server/email/types";

const TOKEN = "A".repeat(43);
const MSG: EmailMessage = { to: "ana@example.test", subject: "s", text: "t", html: "<p>h</p>", idempotencyKey: "verify:abc" };

describe("plantillas de verificación (borrador)", () => {
  const origin = "https://academia.example";
  for (const purpose of ["waitlist_course", "roadmap_delivery"] as const) {
    it(`${purpose}: texto y HTML, una finalidad, vencimiento, ayuda y sin tracking`, () => {
      const link = confirmLink(origin, purpose, TOKEN);
      const e = verificationEmail({ purpose, link, origin, ttlMinutes: 30 });
      expect(e.subject).toBe(
        purpose === "waitlist_course" ? "Confirma tu registro en la lista de espera" : "Confirma tu correo para obtener la guía",
      );
      for (const body of [e.text, e.html]) {
        expect(body).toContain(link);
        expect(body).toContain("30 minutos");
        expect(body).toContain(`${origin}/ayuda`);
        expect(body).toMatch(/no lo solicitaste/);
        expect(body).toMatch(/te suscribe a novedades/);
        expect(body).not.toMatch(/precio|oferta|descuento|plazas|compra ahora/i);
      }
      // El token aparece solo dentro del enlace.
      expect(e.text.split(TOKEN)).toHaveLength(2);
      // Sin imágenes, píxeles ni recursos remotos; los únicos enlaces son del propio sitio.
      expect(e.html).not.toMatch(/<img|<script|<link|url\(|@import/i);
      for (const [, href] of e.html.matchAll(/href="([^"]+)"/g)) expect(href!.startsWith(origin)).toBe(true);
      expect(e.html).toContain('lang="es"');
    });
  }

  it("novedades (DEV-12): una finalidad, confirmación explícita, enlace de baja y sin venta ni tracking", () => {
    const UNSUB = "B".repeat(43);
    const link = confirmLink(origin, "marketing", TOKEN);
    const unsubscribeLink = `${origin}/novedades/baja#${UNSUB}`;
    const e = marketingConfirmationEmail({ link, unsubscribeLink, origin, ttlMinutes: 30 });
    expect(e.subject).toBe("Confirma si quieres recibir novedades");
    expect(link).toBe(`${origin}/confirmar?p=novedades#${TOKEN}`);
    for (const body of [e.text, e.html]) {
      expect(body).toContain(link);
      expect(body).toContain(unsubscribeLink);
      expect(body).toContain("30 minutos");
      expect(body).toContain(`${origin}/ayuda`);
      expect(body).toMatch(/no lo solicitaste/);
      expect(body).toMatch(/Sin tu confirmación no te enviaremos novedades/);
      expect(body).toMatch(/independiente de tu lista de espera y de la guía/);
      expect(body).not.toMatch(/precio|oferta|descuento|plazas|compra ahora/i);
    }
    expect(e.text.split(TOKEN)).toHaveLength(2);
    expect(e.text.split(UNSUB)).toHaveLength(2);
    expect(e.html).not.toMatch(/<img|<script|<link|url\(|@import/i);
    for (const [, href] of e.html.matchAll(/href="([^"]+)"/g)) expect(href!.startsWith(origin)).toBe(true);
  });

  it("la lista de espera aclara que no es compra ni reserva; el roadmap, que no anota al curso", () => {
    const o = "http://localhost:3000";
    expect(verificationEmail({ purpose: "waitlist_course", link: "x", origin: o, ttlMinutes: 30 }).text).toMatch(
      /no es una compra ni reserva una plaza/,
    );
    expect(verificationEmail({ purpose: "roadmap_delivery", link: "x", origin: o, ttlMinutes: 30 }).text).toMatch(
      /no te anota en la lista de espera del curso/,
    );
  });

  it("escapa el HTML del enlace", () => {
    const e = verificationEmail({ purpose: "waitlist_course", link: 'https://a.example/"><b>', origin: "https://a.example", ttlMinutes: 5 });
    expect(e.html).not.toContain('"><b>');
  });
});

describe("adaptador fake", () => {
  it("simula los escenarios en orden y luego acepta", async () => {
    const fake = createFakeSender({ scenarios: ["timeout", "retry", "quota", "permanent"] });
    expect((await fake(MSG)).kind).toBe("retry");
    expect(await fake(MSG)).toMatchObject({ kind: "retry", retryAfterSeconds: 1 });
    expect((await fake(MSG)).kind).toBe("quota");
    expect((await fake(MSG)).kind).toBe("permanent");
    expect(fake.sent).toHaveLength(0);
    expect(await fake(MSG)).toMatchObject({ kind: "accepted" });
    expect(fake.sent).toHaveLength(1);
  });

  it("con carpeta (solo local/CI) deja el mensaje para inspección; sin carpeta lo descarta", async () => {
    const dir = mkdtempSync(join(tmpdir(), "fake-mail-"));
    try {
      await createFakeSender({ sinkDir: dir })(MSG);
      const files = readdirSync(dir);
      expect(files).toHaveLength(1);
      expect(JSON.parse(readFileSync(join(dir, files[0]!), "utf8"))).toMatchObject({ to: MSG.to, subject: "s" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("adaptador Resend (desactivado; fetch simulado, sin red)", () => {
  const respond = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status, headers }));

  it("POST /emails con Bearer, Idempotency-Key estable y texto + HTML", async () => {
    const f = respond(200, { id: "msg_1" });
    const r = await createResendSender({ apiKey: "re_sintetico", from: "Academia <hola@academia.example>", fetch: f })(MSG);
    expect(r).toEqual({ kind: "accepted", providerId: "msg_1" });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.resend.com/emails");
    const h = init!.headers as Record<string, string>;
    expect(h.authorization).toBe("Bearer re_sintetico");
    expect(h["idempotency-key"]).toBe("verify:abc");
    expect(JSON.parse(init!.body as string)).toEqual({
      from: "Academia <hola@academia.example>",
      to: ["ana@example.test"],
      subject: "s",
      text: "t",
      html: "<p>h</p>",
    });
  });

  it("clasifica las respuestas: frecuencia, cuota, 5xx, 4xx, red y timeout", async () => {
    const send = (f: typeof fetch, timeoutMs?: number) =>
      createResendSender({ apiKey: "k", from: "hola@academia.example", fetch: f, ...(timeoutMs ? { timeoutMs } : {}) })(MSG);
    expect(await send(respond(429, { name: "rate_limit_exceeded" }, { "retry-after": "2" }))).toEqual({
      kind: "retry",
      reason: "rate_limit_exceeded",
      retryAfterSeconds: 2,
    });
    expect((await send(respond(429, { name: "daily_quota_exceeded" }))).kind).toBe("quota");
    expect((await send(respond(429, { name: "monthly_quota_exceeded" }))).kind).toBe("quota");
    expect(await send(respond(503, {}))).toEqual({ kind: "retry", reason: "http_503" });
    expect(await send(respond(422, { name: "validation_error", message: "ana@example.test inválido" }))).toEqual({
      kind: "permanent",
      reason: "validation_error",
    });
    expect((await send(respond(409, { name: "invalid_idempotent_request" }))).kind).toBe("permanent");
    expect(await send(vi.fn<typeof fetch>(async () => Promise.reject(new TypeError("fetch failed"))))).toEqual({
      kind: "retry",
      reason: "network",
    });
    const hang = vi.fn<typeof fetch>(
      (_u, init) => new Promise((_r, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    expect(await send(hang, 20)).toEqual({ kind: "retry", reason: "timeout" });
  });

  it("el motivo guardado nunca copia el mensaje del proveedor (puede traer la dirección)", async () => {
    const r = await createResendSender({ apiKey: "k", from: "hola@academia.example", fetch: respond(400, { name: "Con espacios y ana@example.test" }) })(MSG);
    expect(r).toEqual({ kind: "permanent", reason: "http_400" });
  });
});
