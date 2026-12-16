import { createPublicKey, verify, type JsonWebKey, type KeyObject } from "node:crypto";

/**
 * Validación en el origen del token de Cloudflare Access (DEV-15, ADR-0018).
 *
 * En el VPS el puerto de la app escucha en loopback, que es accesible para cualquier usuario del servidor. Access
 * en Cloudflare no protege de una conexión local directa, así que la app exige en cada petición el JWT que Access
 * agrega (`Cf-Access-Jwt-Assertion`): firma RS256 con las claves públicas del equipo, emisor, audiencia y vigencia.
 * Sin dependencias: `node:crypto` importa la clave JWK y verifica la firma.
 */

export type AccessConfig = { teamDomain: string; aud: string };
export type AccessVerdict = { ok: true } | { ok: false; reason: AccessDenial };
export type AccessDenial =
  | "missing"
  | "malformed"
  | "algorithm"
  | "unknown_key"
  | "signature"
  | "issuer"
  | "audience"
  | "expired"
  | "not_yet_valid"
  | "keys_unavailable";

/** Un JWT de Access ronda 1 KB; más que esto no se procesa. */
const MAX_TOKEN_LENGTH = 8192;
/** Tolerancia de reloj entre Cloudflare y el servidor. */
const CLOCK_SKEW_SECONDS = 60;

export type KeySource = { get(kid: string): Promise<KeyObject | null | "unavailable"> };

/**
 * Claves públicas del equipo de Access (`<equipo>/cdn-cgi/access/certs`), en memoria. Se renuevan cada 10 minutos
 * y, ante un `kid` desconocido (rotación), como mucho una vez cada 30 segundos. Si no se pueden obtener y no hay
 * copia, el resultado es «unavailable» y la petición se rechaza: nunca se deja pasar por falta de claves.
 */
export function createKeySource(
  teamDomain: string,
  opts: { fetch?: typeof fetch; now?: () => number; ttlMs?: number; refetchMs?: number; timeoutMs?: number } = {},
): KeySource {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const ttl = opts.ttlMs ?? 10 * 60_000;
  const minGap = opts.refetchMs ?? 30_000;
  const timeout = opts.timeoutMs ?? 3_000;
  let keys = new Map<string, KeyObject>();
  let fetchedAt = -Infinity;
  let attemptedAt = -Infinity;
  let inflight: Promise<void> | null = null;

  async function refresh(): Promise<void> {
    attemptedAt = now();
    try {
      const res = await doFetch(`${teamDomain}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(timeout) });
      if (!res.ok) return;
      const body = (await res.json()) as { keys?: (JsonWebKey & { kid?: string })[] };
      const next = new Map<string, KeyObject>();
      for (const jwk of body.keys ?? []) {
        if (jwk.kty !== "RSA" || typeof jwk.kid !== "string") continue;
        try {
          next.set(jwk.kid, createPublicKey({ key: jwk, format: "jwk" }));
        } catch {
          // Clave mal formada: se ignora esa sola.
        }
      }
      if (next.size > 0) {
        keys = next;
        fetchedAt = now();
      }
    } catch {
      // Red o JSON: se conserva la copia anterior, si la hay.
    }
  }

  function load(): Promise<void> {
    inflight ??= refresh().finally(() => (inflight = null));
    return inflight;
  }

  return {
    async get(kid) {
      if (now() - fetchedAt > ttl && now() - attemptedAt > minGap) await load();
      else if (!keys.has(kid) && now() - attemptedAt > minGap) await load();
      if (keys.size === 0) return "unavailable";
      return keys.get(kid) ?? null;
    },
  };
}

function decodeJson(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const B64URL = /^[A-Za-z0-9_-]+$/;

export async function verifyAccessToken(
  token: string | null | undefined,
  config: AccessConfig,
  keys: KeySource,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<AccessVerdict> {
  if (!token) return { ok: false, reason: "missing" };
  if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((p) => B64URL.test(p))) return { ok: false, reason: "malformed" };
  const [h, p, s] = parts as [string, string, string];
  const header = decodeJson(h);
  const payload = decodeJson(p);
  if (!header || !payload) return { ok: false, reason: "malformed" };
  // Solo RS256: descarta «none», HS256 con la clave pública como secreto y cualquier otro.
  if (header.alg !== "RS256" || typeof header.kid !== "string") return { ok: false, reason: "algorithm" };

  const key = await keys.get(header.kid);
  if (key === "unavailable") return { ok: false, reason: "keys_unavailable" };
  if (!key) return { ok: false, reason: "unknown_key" };
  if (!verify("RSA-SHA256", Buffer.from(`${h}.${p}`), key, Buffer.from(s, "base64url"))) {
    return { ok: false, reason: "signature" };
  }

  if (payload.iss !== config.teamDomain) return { ok: false, reason: "issuer" };
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(config.aud)) return { ok: false, reason: "audience" };
  if (typeof payload.exp !== "number" || payload.exp + CLOCK_SKEW_SECONDS <= nowSeconds) {
    return { ok: false, reason: "expired" };
  }
  if (typeof payload.nbf === "number" && payload.nbf - CLOCK_SKEW_SECONDS > nowSeconds) {
    return { ok: false, reason: "not_yet_valid" };
  }
  return { ok: true };
}
