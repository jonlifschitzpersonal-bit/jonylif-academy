import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createKeySource, verifyAccessToken, type KeySource } from "@/server/access/cloudflare-access";
import { accessGate } from "@/server/access/gate";

/** DEV-15, ADR-0018: JWT de Cloudflare Access validado en el origen. Claves y tokens sintéticos, sin red. */
const TEAM = "https://equipo-prueba.cloudflareaccess.com";
const AUD = "a".repeat(64);
const NOW = 1_800_000_000;
const CONFIG = { teamDomain: TEAM, aud: AUD };

const pair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const main = pair();
const other = pair();

function jwt(over: Record<string, unknown> = {}, opts: { kid?: string; alg?: string; key?: KeyObject } = {}) {
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const h = enc({ alg: opts.alg ?? "RS256", kid: opts.kid ?? "k1", typ: "JWT" });
  const p = enc({ iss: TEAM, aud: [AUD], exp: NOW + 600, iat: NOW, nbf: NOW, email: "persona@example.test", ...over });
  const s = sign("RSA-SHA256", Buffer.from(`${h}.${p}`), opts.key ?? main.privateKey).toString("base64url");
  return `${h}.${p}.${s}`;
}

const fixedKeys = (map: Record<string, KeyObject>): KeySource => ({ get: async (kid) => map[kid] ?? null });
const KEYS = fixedKeys({ k1: main.publicKey });

describe("verifyAccessToken", () => {
  it("acepta un token firmado por el equipo, con emisor, audiencia y vigencia correctos", async () => {
    expect(await verifyAccessToken(jwt(), CONFIG, KEYS, NOW)).toEqual({ ok: true });
    expect(await verifyAccessToken(jwt({ aud: AUD }), CONFIG, KEYS, NOW)).toEqual({ ok: true });
  });

  it.each([
    ["sin token", null, "missing"],
    ["vacío", "", "missing"],
    ["no es un JWT", "abc", "malformed"],
    ["partes con caracteres inválidos", "a.b.c=", "malformed"],
    ["JSON roto", "eyJ.eyJ.abc", "malformed"],
    ["demasiado largo", "a".repeat(9000), "malformed"],
  ])("rechaza %s", async (_, token, reason) => {
    expect(await verifyAccessToken(token, CONFIG, KEYS, NOW)).toEqual({ ok: false, reason });
  });

  it("solo admite RS256: «none» y HS256 se rechazan sin buscar claves", async () => {
    const get = vi.fn();
    expect(await verifyAccessToken(jwt({}, { alg: "none" }), CONFIG, { get }, NOW)).toMatchObject({ reason: "algorithm" });
    expect(await verifyAccessToken(jwt({}, { alg: "HS256" }), CONFIG, { get }, NOW)).toMatchObject({ reason: "algorithm" });
    expect(get).not.toHaveBeenCalled();
  });

  it("rechaza una firma de otra clave, una clave desconocida y un contenido alterado", async () => {
    expect(await verifyAccessToken(jwt({}, { key: other.privateKey }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "signature" });
    expect(await verifyAccessToken(jwt({}, { kid: "k9" }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "unknown_key" });
    const [h, , s] = jwt().split(".");
    const forged = Buffer.from(JSON.stringify({ iss: TEAM, aud: [AUD], exp: NOW + 9999 })).toString("base64url");
    expect(await verifyAccessToken(`${h}.${forged}.${s}`, CONFIG, KEYS, NOW)).toMatchObject({ reason: "signature" });
  });

  it("rechaza otro emisor, otra audiencia, vencido y todavía no vigente (60 s de tolerancia)", async () => {
    expect(await verifyAccessToken(jwt({ iss: "https://otro.cloudflareaccess.com" }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "issuer" });
    expect(await verifyAccessToken(jwt({ aud: ["b".repeat(64)] }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "audience" });
    expect(await verifyAccessToken(jwt({ exp: NOW - 61 }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "expired" });
    expect(await verifyAccessToken(jwt({ exp: NOW - 30 }), CONFIG, KEYS, NOW)).toEqual({ ok: true });
    expect(await verifyAccessToken(jwt({ exp: undefined }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "expired" });
    expect(await verifyAccessToken(jwt({ nbf: NOW + 120 }), CONFIG, KEYS, NOW)).toMatchObject({ reason: "not_yet_valid" });
  });
});

describe("createKeySource", () => {
  const jwks = (...entries: [string, KeyObject][]) => ({
    keys: entries.map(([kid, k]) => ({ ...k.export({ format: "jwk" }), kid, alg: "RS256", use: "sig" })),
  });
  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it("descarga las claves del equipo una vez y las reusa", async () => {
    const f = vi.fn<(url: string) => Promise<Response>>(async () => ok(jwks(["k1", main.publicKey])));
    const keys = createKeySource(TEAM, { fetch: f as typeof fetch });
    expect(await verifyAccessToken(jwt(), CONFIG, keys, NOW)).toEqual({ ok: true });
    expect(await verifyAccessToken(jwt(), CONFIG, keys, NOW)).toEqual({ ok: true });
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![0]).toBe(`${TEAM}/cdn-cgi/access/certs`);
  });

  it("ante una clave nueva (rotación) vuelve a descargar, como mucho cada 30 s", async () => {
    let t = 0;
    let body = jwks(["k1", main.publicKey]);
    const f = vi.fn(async () => ok(body));
    const keys = createKeySource(TEAM, { fetch: f as typeof fetch, now: () => t });
    expect(await keys.get("k1")).not.toBeNull();
    body = jwks(["k2", other.publicKey]);
    t = 10_000;
    expect(await keys.get("k2")).toBeNull(); // dentro de los 30 s no insiste
    t = 31_000;
    expect(await keys.get("k2")).not.toBeNull();
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("sin claves (red caída o respuesta inválida) responde «unavailable», y conserva la copia anterior si la había", async () => {
    const down = createKeySource(TEAM, { fetch: (async () => {
      throw new Error("red");
    }) as typeof fetch });
    expect(await verifyAccessToken(jwt(), CONFIG, down, NOW)).toEqual({ ok: false, reason: "keys_unavailable" });
    const bad = createKeySource(TEAM, { fetch: (async () => ok({ keys: [{ kty: "EC", kid: "x" }] })) as typeof fetch });
    expect(await bad.get("x")).toBe("unavailable");

    let t = 0;
    let fail = false;
    const flaky = createKeySource(TEAM, {
      now: () => t,
      fetch: (async () => {
        if (fail) return new Response("", { status: 500 });
        return ok(jwks(["k1", main.publicKey]));
      }) as typeof fetch,
    });
    expect(await flaky.get("k1")).not.toBeNull();
    fail = true;
    t = 11 * 60_000; // vencida la copia: intenta, falla y sigue con la anterior
    expect(await flaky.get("k1")).not.toBeNull();
  });
});

describe("accessGate", () => {
  const STAGING = { APP_ENV: "staging", ACCESS_ENFORCED: "true", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };

  it("sin ACCESS_ENFORCED deja pasar todo (local, CI, producción)", async () => {
    expect(await accessGate(null, { env: {} })).toEqual({ allow: true });
    expect(await accessGate(null, { env: { APP_ENV: "production" } })).toEqual({ allow: true });
  });

  it("en staging exige un token válido: 403 sin token o con uno inválido", async () => {
    expect(await accessGate(null, { env: STAGING, keys: KEYS, now: NOW })).toEqual({ allow: false, status: 403, reason: "missing" });
    expect(await accessGate(jwt({ aud: ["c".repeat(64)] }), { env: STAGING, keys: KEYS, now: NOW })).toMatchObject({ status: 403 });
    expect(await accessGate(jwt(), { env: STAGING, keys: KEYS, now: NOW })).toEqual({ allow: true });
  });

  it("falla cerrado: staging sin Access o con configuración inválida responde 503 a todo", async () => {
    expect(await accessGate(jwt(), { env: { APP_ENV: "staging" } })).toEqual({ allow: false, status: 503, reason: "config" });
    expect(await accessGate(jwt(), { env: { ...STAGING, ACCESS_AUD: "corta" } })).toMatchObject({ status: 503 });
    expect(await accessGate(jwt(), { env: { ACCESS_ENFORCED: "true" } })).toMatchObject({ status: 503 });
  });

  it("sin claves disponibles responde 503, no 403 ni paso libre", async () => {
    const none: KeySource = { get: async () => "unavailable" };
    expect(await accessGate(jwt(), { env: STAGING, keys: none, now: NOW })).toEqual({ allow: false, status: 503, reason: "keys_unavailable" });
  });
});
