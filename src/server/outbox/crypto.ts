import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Cifrado autenticado del payload sensible del outbox (DEV-10, S05_P03 §6.2): AES-256-GCM con una clave que
 * no vive en la base (OUTBOX_ENCRYPTION_KEY). Los datos asociados (AAD) atan el payload a su fila: copiarlo a
 * otro mensaje hace fallar el descifrado. Formato: versión (1 byte) | IV (12) | tag (16) | texto cifrado.
 */
const VERSION = 1;

export function parseOutboxKey(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("OUTBOX_ENCRYPTION_KEY debe tener 32 bytes");
  return key;
}

export function sealPayload(key: Buffer, plaintext: string, aad: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), body]);
}

/** null si la versión, la clave, los datos asociados o el contenido no coinciden (nunca un texto alterado). */
export function openPayload(key: Buffer, sealed: Buffer, aad: string): string | null {
  if (sealed.length < 1 + 12 + 16 || sealed[0] !== VERSION) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, sealed.subarray(1, 13));
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(sealed.subarray(13, 29));
    return Buffer.concat([decipher.update(sealed.subarray(29)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
