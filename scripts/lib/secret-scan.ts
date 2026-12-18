/** Patrones del escaneo de secretos (DEV-14). Probados en tests/unit/secret-scan.test.ts. */
export type SecretFinding = { kind: string; line: number };

const PATTERNS: { kind: string; re: RegExp }[] = [
  { kind: "clave privada", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: "token JWT (p. ej. clave de Supabase)", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { kind: "clave de Supabase", re: /\bsb_(?:secret|publishable)_[A-Za-z0-9_-]{16,}/ },
  { kind: "clave de Resend", re: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/ },
  { kind: "token de GitHub", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/ },
  { kind: "clave de AWS", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { kind: "clave de Anthropic u OpenAI", re: /\bsk-(?:ant-)?[A-Za-z0-9_-]{24,}/ },
  // Conexión con contraseña literal (no plantillas con ${...} ni marcadores como <password>).
  { kind: "URL de base de datos con contraseña", re: /\bpostgres(?:ql)?:\/\/[^:\s/'"`$<]+:(?![$<{])[^@\s'"`]{6,}@/ },
];

/** Dominios de correo admitidos en el repo: reservados para ejemplos y direcciones técnicas sin buzón. */
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})\b/g;
const ALLOWED_EMAIL_DOMAINS = [
  /(?:^|\.)example\.(?:test|com|org|net)$/i,
  /(?:^|\.)example$/i, // TLD reservado (RFC 2606)
  /(?:^|\.)test$/i,
  /(?:^|\.)invalid$/i,
  /(?:^|\.)localhost$/i,
  /^anthropic\.com$/i, // línea de coautoría de los commits (noreply)
];
/** Direcciones admitidas: la de ejemplo del mensaje de formato del correo y el contacto público del sitio. */
const ALLOWED_ADDRESSES = new Set([
  "nombre@dominio.com",
  // Contacto público del sitio, aprobado por el propietario el 2026-12-17 (src/content/contact.ts, DEV-16).
  "jonlifschitz@gmail.com",
]);
/**
 * Marcador para una línea con un valor sintético que parece real (p. ej. una URL de prueba con contraseña inventada).
 * Debe ir en la misma línea y queda a la vista en la revisión.
 */
export const SYNTHETIC_MARKER = "secret-scan: sintético";

/** Falsos positivos de correo: especificadores de paquetes npm (`@scope/pkg@1.2.3`) y similares. */
const NOT_EMAIL_CONTEXT = /^(?:\d|[a-z-]+\/)/;

export function findSecrets(file: string, text: string): SecretFinding[] {
  const out: SecretFinding[] = [];
  const lines = text.split(/\r?\n/);
  // El lockfile solo tiene nombres, versiones e integridad: los patrones de correo no aplican.
  const checkEmails = !/(^|\/)package-lock\.json$/.test(file);
  lines.forEach((line, i) => {
    if (line.includes(SYNTHETIC_MARKER)) return;
    for (const p of PATTERNS) if (p.re.test(line)) out.push({ kind: p.kind, line: i + 1 });
    if (!checkEmails) return;
    for (const m of line.matchAll(EMAIL_RE)) {
      const domain = m[1]!;
      if (ALLOWED_EMAIL_DOMAINS.some((d) => d.test(domain))) continue;
      if (ALLOWED_ADDRESSES.has(m[0].toLowerCase())) continue;
      if (NOT_EMAIL_CONTEXT.test(domain)) continue;
      out.push({ kind: "correo fuera de los dominios de ejemplo", line: i + 1 });
    }
  });
  return out;
}
