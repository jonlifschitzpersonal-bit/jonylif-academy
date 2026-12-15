import { isIP } from "node:net";

/**
 * Piezas comunes de los Route Handlers de captación (DEV-09/10): respuestas JSON sin caché, lectura acotada
 * del cuerpo, control de origen y tipo de contenido, e IP del proxy de confianza.
 */
export function jsonReply(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

/** Lee el cuerpo sin aceptar más de `max` bytes ni UTF-8 inválido. null si se excede o no se puede leer. */
export async function readBody(req: Request, max: number): Promise<string | null> {
  const declared = req.headers.get("content-length");
  if (declared !== null && !(Number(declared) <= max)) return null;
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return null;
  }
}

/** IP del cliente solo desde la cabecera que fija el proxy de confianza; nunca de X-Forwarded-For del cliente. */
export function clientIp(req: Request, header: string | undefined): string | null {
  if (!header) return null;
  const value = req.headers.get(header)?.trim() ?? "";
  return isIP(value) ? value : null;
}

/**
 * Solo el propio sitio (sin CORS, Origin obligatorio: CSRF y abuso desde otros orígenes) y solo JSON.
 * Devuelve la respuesta de rechazo o null si pasa.
 */
export function rejectForeign(req: Request, appOrigin: string, errorBody: (e: "forbidden" | "invalid_request") => unknown) {
  if (req.headers.get("origin") !== new URL(appOrigin).origin) return jsonReply(403, errorBody("forbidden"));
  const type = (req.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (type !== "application/json") return jsonReply(415, errorBody("invalid_request"));
  return null;
}

/** JSON del cuerpo acotado: «too_large» (413), «malformed» (400) o el valor. */
export async function readJson(req: Request, max: number): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  const text = await readBody(req, max);
  if (text === null) return { ok: false, status: 413 };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400 };
  }
}

/** SQLSTATE saneado para el registro técnico (nunca el mensaje del error, que puede llevar datos). */
export function sqlStateOf(e: unknown): string {
  const code = (e as { code?: unknown }).code;
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : "unknown";
}
