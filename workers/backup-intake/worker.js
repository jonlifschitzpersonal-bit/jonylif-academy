/**
 * Recepción de copias de la academia (DEV-16, ADR-0021, actualización del 2026-12-16).
 * Worker de Cloudflare con el bucket R2 enlazado (BUCKET). SOLO ESCRIBE: no tiene ruta para leer, listar ni borrar.
 * - `PUT /<daily|weekly>/academy-<entorno>-<fecha>-s<esquema>.jlab` con `Authorization: Bearer <token>`.
 * - TOKENS (JSON) guarda, por entorno, el SHA-256 del token, nunca el token: un token de staging no puede escribir
 *   copias con nombre de producción.
 * - Solo acepta sobres cifrados (empiezan con `JLAB1\n`), hasta 50 MB, y nunca pisa un objeto existente.
 * - Respuestas sin cuerpo y sin detalles. No registra nada.
 */
const KEY_RE = /^(daily|weekly)\/academy-(staging|production)-\d{8}T\d{6}Z-s\d{4}\.jlab$/;
const MAGIC = [0x4a, 0x4c, 0x41, 0x42, 0x31, 0x0a]; // "JLAB1\n"
export const MAX_BYTES = 50 * 1024 * 1024;

const status = (code) => new Response(null, { status: code, headers: { "cache-control": "no-store" } });

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comparación en tiempo constante de dos hex de igual largo. */
function sameHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handle(request, env) {
  if (request.method !== "PUT") return status(405);
  // Sin decodificar: un nombre válido no tiene caracteres que necesiten escaparse.
  const key = new URL(request.url).pathname.slice(1);
  const m = KEY_RE.exec(key);
  if (!m) return status(404);

  let tokens;
  try {
    tokens = JSON.parse(env.TOKENS || "{}");
  } catch {
    return status(503); // configuración rota: no se acepta nada
  }
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (token.length < 32 || !sameHex(await sha256Hex(token), tokens[m[2]])) return status(401);

  const declared = Number(request.headers.get("content-length"));
  if (!(declared > 0 && declared <= MAX_BYTES)) return status(413);
  if (await env.BUCKET.head(key)) return status(412);

  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength !== declared || body.byteLength > MAX_BYTES) return status(400);
  if (!MAGIC.every((b, i) => body[i] === b)) return status(415);

  await env.BUCKET.put(key, body, { httpMetadata: { contentType: "application/octet-stream" } });
  return status(201);
}

const worker = { fetch: handle };
export default worker;
