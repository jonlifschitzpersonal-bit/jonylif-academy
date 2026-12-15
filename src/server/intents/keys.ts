import { createHmac } from "node:crypto";

/**
 * Huellas HMAC-SHA256 (32 bytes) con RATE_LIMIT_SECRET. La base nunca guarda la clave de idempotencia, el
 * correo ni la IP en claro: solo estas huellas, que sin la clave no se pueden recalcular por diccionario.
 */
export function fingerprint(secret: string, ...parts: string[]): Buffer {
  const h = createHmac("sha256", secret);
  // Separador de longitud fija: evita ambigüedades entre ("ab","c") y ("a","bc").
  for (const p of parts) h.update(`${Buffer.byteLength(p)}:${p}|`);
  return h.digest();
}
