import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { confirmLink, purposeFromSlug, slugFor } from "@/domain/verification/link";
import { openPayload, parseOutboxKey, sealPayload } from "@/server/outbox/crypto";
import { backoffSeconds } from "@/server/outbox/worker";
import { hashToken, newToken, TOKEN_RE } from "@/server/verification/tokens";

describe("tokens de verificación (DEV-10)", () => {
  it("32 bytes aleatorios en base64url; la base solo ve el SHA-256", () => {
    const a = newToken();
    const b = newToken();
    expect(a.token).toMatch(TOKEN_RE);
    expect(Buffer.from(a.token, "base64url")).toHaveLength(32);
    expect(a.token).not.toBe(b.token);
    expect(a.hash).toHaveLength(32);
    expect(a.hash.equals(hashToken(a.token))).toBe(true);
    expect(a.hash.includes(Buffer.from(a.token))).toBe(false);
  });
});

describe("enlace de confirmación", () => {
  it("el token va en el fragmento (no llega al servidor) y el propósito en la query", () => {
    const { token } = newToken();
    const link = new URL(confirmLink("https://academia.example/x?y=1", "waitlist_course", token));
    expect(link.origin + link.pathname).toBe("https://academia.example/confirmar");
    expect(link.search).toBe("?p=curso");
    expect(link.hash).toBe(`#${token}`);
    expect(confirmLink("http://localhost:3000", "roadmap_delivery", token)).toContain("?p=roadmap#");
  });

  it("solo dos propósitos admitidos en el enlace; marketing no", () => {
    expect(purposeFromSlug("curso")).toBe("waitlist_course");
    expect(purposeFromSlug("roadmap")).toBe("roadmap_delivery");
    expect(purposeFromSlug("novedades")).toBe("marketing");
    expect(slugFor("marketing")).toBe("novedades");
    for (const s of ["marketing", "", null, undefined, "CURSO", "__proto__", "toString"]) expect(purposeFromSlug(s)).toBeNull();
    expect(slugFor("roadmap_delivery")).toBe("roadmap");
  });
});

describe("cifrado del outbox (AES-256-GCM)", () => {
  const key = randomBytes(32);
  it("ida y vuelta; el texto cifrado no contiene el token", () => {
    const sealed = sealPayload(key, '{"t":"secreto-sintetico"}', "verify:1");
    expect(sealed.includes(Buffer.from("secreto-sintetico"))).toBe(false);
    expect(openPayload(key, sealed, "verify:1")).toBe('{"t":"secreto-sintetico"}');
  });

  it("falla cerrado: otra clave, otra fila (AAD), bytes alterados o versión desconocida", () => {
    const sealed = sealPayload(key, "x", "verify:1");
    expect(openPayload(randomBytes(32), sealed, "verify:1")).toBeNull();
    expect(openPayload(key, sealed, "verify:2")).toBeNull();
    const tampered = Buffer.from(sealed);
    tampered[tampered.length - 1]! ^= 1;
    expect(openPayload(key, tampered, "verify:1")).toBeNull();
    const version = Buffer.from(sealed);
    version[0] = 9;
    expect(openPayload(key, version, "verify:1")).toBeNull();
    expect(openPayload(key, Buffer.alloc(10), "verify:1")).toBeNull();
  });

  it("la clave debe tener 32 bytes", () => {
    expect(parseOutboxKey(Buffer.alloc(32).toString("base64"))).toHaveLength(32);
    expect(() => parseOutboxKey(Buffer.alloc(16).toString("base64"))).toThrow();
  });
});

describe("backoff de reintentos", () => {
  it("exponencial con tope de 15 min y jitter acotado; respeta Retry-After", () => {
    expect(backoffSeconds(0, undefined, () => 0.5)).toBe(30);
    expect(backoffSeconds(1, undefined, () => 0.5)).toBe(60);
    expect(backoffSeconds(10, undefined, () => 0.5)).toBe(900);
    expect(backoffSeconds(0, undefined, () => 0)).toBe(24);
    expect(backoffSeconds(0, undefined, () => 1)).toBe(36);
    expect(backoffSeconds(0, 120, () => 0.5)).toBe(120);
  });
});
