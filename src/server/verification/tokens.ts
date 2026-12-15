import { createHash, randomBytes } from "node:crypto";

/**
 * Credenciales de verificación (DEV-10, S05_P03 §6.1). 32 bytes de un CSPRNG en base64url (43 caracteres).
 * La base guarda solo el SHA-256: con 256 bits de entropía no hace falta HMAC ni sal, y un volcado de la
 * tabla no permite confirmar nada. El token crudo solo existe en el correo y, cifrado, en el outbox.
 */
export const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function newToken(): { token: string; hash: Buffer } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): Buffer {
  return createHash("sha256").update(token, "utf8").digest();
}
