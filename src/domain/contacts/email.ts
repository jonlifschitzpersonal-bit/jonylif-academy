/**
 * Normalización y validación de email (DEV-08, P03 §4). Política explícita:
 * - Se recortan espacios externos; cualquier espacio o carácter de control interno es inválido.
 * - El dominio se guarda en minúsculas. La parte local se guarda tal cual, pero la clave de deduplicación
 *   (`key`) la compara sin mayúsculas: en la práctica los proveedores no distinguen mayúsculas.
 * - No se quitan puntos ni sufijos «+»: no se asume equivalencia entre direcciones de ningún proveedor.
 * - Formatos no admitidos en el MVP: parte local entre comillas, caracteres no ASCII (incluidos dominios
 *   internacionalizados) y literales IP. Se rechazan con un motivo comprensible.
 */
export type EmailResult =
  | { ok: true; email: string; key: string }
  | { ok: false; reason: "empty" | "too_long" | "format" | "unsupported" };

const LOCAL_RE = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export const EMAIL_MAX = 254;

export function normalizeEmail(input: string): EmailResult {
  const value = input.trim();
  if (value === "") return { ok: false, reason: "empty" };
  if (value.length > EMAIL_MAX) return { ok: false, reason: "too_long" };
  if (/[\s\u0000-\u001f\u007f]/.test(value)) return { ok: false, reason: "format" };
  if (/[^\x20-\x7e]/.test(value)) return { ok: false, reason: "unsupported" };
  const at = value.lastIndexOf("@");
  if (at <= 0 || at === value.length - 1 || value.indexOf("@") !== at) {
    return { ok: false, reason: value.startsWith('"') ? "unsupported" : "format" };
  }
  const local = value.slice(0, at);
  const domain = value.slice(at + 1).toLowerCase();
  if (local.startsWith('"') || domain.startsWith("[")) return { ok: false, reason: "unsupported" };
  if (local.length > 64 || !LOCAL_RE.test(local)) return { ok: false, reason: "format" };
  const labels = domain.split(".");
  if (labels.length < 2 || domain.length > 253 || !labels.every((l) => LABEL_RE.test(l))) {
    return { ok: false, reason: "format" };
  }
  if (!/^[a-z]{2,63}$/.test(labels[labels.length - 1]!)) return { ok: false, reason: "format" };
  const email = `${local}@${domain}`;
  return { ok: true, email, key: `${local.toLowerCase()}@${domain}` };
}
