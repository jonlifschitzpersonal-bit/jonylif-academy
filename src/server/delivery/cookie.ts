import { DELIVERY_PATHS } from "@/content/delivery";
import { TOKEN_RE } from "@/server/verification/tokens";

/**
 * Cookie de la sesión de descarga (DEV-11, ADR-0013 §3). Credencial opaca (32 bytes base64url); la base guarda
 * solo su SHA-256. HttpOnly (el JavaScript de la página no la ve), SameSite=Strict, Secure y prefijo __Secure-
 * en HTTPS, y Path restringido a las páginas del roadmap: no viaja al resto del sitio ni a la API.
 */
const BASE_NAME = "ja_r00";

function secure(origin: string): boolean {
  return new URL(origin).protocol === "https:";
}

export function sessionCookieName(origin: string): string {
  return secure(origin) ? `__Secure-${BASE_NAME}` : BASE_NAME;
}

export function sessionCookie(origin: string, token: string, maxAgeSeconds: number): string {
  return [
    `${sessionCookieName(origin)}=${token}`,
    `Path=${DELIVERY_PATHS.scope}`,
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure(origin) ? ["Secure"] : []),
  ].join("; ");
}

/** Token de la cabecera Cookie, o null si falta o no tiene la forma de una credencial. */
export function sessionTokenFrom(cookieHeader: string | null, origin: string): string | null {
  if (!cookieHeader) return null;
  const name = sessionCookieName(origin);
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== name) continue;
    const value = part.slice(eq + 1).trim();
    return TOKEN_RE.test(value) ? value : null;
  }
  return null;
}

export function validSessionToken(value: string | undefined): string | null {
  return value !== undefined && TOKEN_RE.test(value) ? value : null;
}
