import { createHash } from "node:crypto";

/**
 * Política de seguridad de la guía HTML (DEV-11, ADR-0013 §5). La guía se sirve en un `sandbox` SIN
 * `allow-same-origin`: queda en un origen opaco, así que no puede usar la cookie de la sesión, leer el sitio
 * ni llamar a la API. Solo corren sus scripts en línea, permitidos por hash: el archivo ya pasó la verificación
 * de SHA-256 contra el manifiesto aprobado, así que sus scripts son los aprobados. Nada se carga de otro origen.
 * Costo aceptado: el progreso del checklist no persiste (sin localStorage en origen opaco).
 */
const INLINE_SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;

export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  for (const m of html.matchAll(INLINE_SCRIPT_RE)) {
    // Un script con src no se permite (no hay ningún origen de scripts habilitado).
    if (/\bsrc\s*=/i.test(m[1] ?? "")) continue;
    hashes.add(`'sha256-${createHash("sha256").update(m[2] ?? "", "utf8").digest("base64")}'`);
  }
  return [...hashes];
}

export function guideCsp(html: Buffer): string {
  const hashes = inlineScriptHashes(html.toString("utf8"));
  const sandbox = ["sandbox", ...(hashes.length > 0 ? ["allow-scripts"] : []), "allow-popups", "allow-popups-to-escape-sandbox"];
  return [
    "default-src 'none'",
    `script-src ${hashes.length > 0 ? hashes.join(" ") : "'none'"}`,
    "style-src 'unsafe-inline'",
    "img-src data:",
    "font-src data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    sandbox.join(" "),
  ].join("; ");
}
