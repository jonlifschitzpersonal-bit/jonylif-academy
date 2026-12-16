/**
 * Destino externo de las copias (DEV-16, ADR-0021, actualización del 2026-12-16): un bucket de Cloudflare R2 solo
 * de la academia, al que se escribe a través de un Worker propio (`workers/backup-intake`) que SOLO acepta subir
 * copias cifradas. El servidor tiene un token de subida por entorno; el Worker guarda solo su SHA-256.
 * Quien tenga el token puede agregar copias, pero no leerlas, listarlas, borrarlas ni pisarlas.
 *
 * Retención por prefijo, con reglas de ciclo de vida del bucket (no las borra este código):
 *   daily/  → 7 días;   weekly/ → 28 días (una copia por semana, la del domingo UTC).
 */
export type IntakeConfig = { url: string; token: string };

const URL_RE = /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43,128}$/;
const OBJECT_RE = /^(daily|weekly)\/[a-z0-9._-]{8,128}$/;

export function intakeConfigFromEnv(env: Record<string, string | undefined>): IntakeConfig | null {
  const url = env.BACKUP_INTAKE_URL || undefined;
  const token = env.BACKUP_INTAKE_TOKEN || undefined;
  if (!url && !token) return null;
  if (!url || !token) throw new Error("Destino incompleto: hacen falta BACKUP_INTAKE_URL y BACKUP_INTAKE_TOKEN");
  if (!URL_RE.test(url)) throw new Error("BACKUP_INTAKE_URL debe ser https://<worker>.<cuenta>.workers.dev");
  if (!TOKEN_RE.test(token)) throw new Error("BACKUP_INTAKE_TOKEN debe tener al menos 43 caracteres base64url");
  return { url, token };
}

/** Nombres de los objetos de una copia: siempre la diaria y, los domingos UTC, también la semanal. */
export function objectKeys(fileName: string, now: Date): string[] {
  const keys = [`daily/${fileName}`];
  if (now.getUTCDay() === 0) keys.push(`weekly/${fileName}`);
  for (const k of keys) if (!OBJECT_RE.test(k)) throw new Error("Nombre de copia inválido");
  return keys;
}

/**
 * Sube una copia. El Worker responde 201 si la guardó y 412 si ya existía (nunca pisa).
 * Lanza sin incluir el token ni el cuerpo de la respuesta.
 */
export async function uploadBackup(
  cfg: IntakeConfig,
  key: string,
  body: Uint8Array<ArrayBuffer>,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!OBJECT_RE.test(key)) throw new Error("Nombre de copia inválido");
  const res = await fetchImpl(`${cfg.url}/${key}`, {
    method: "PUT",
    body,
    headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/octet-stream" },
    signal: AbortSignal.timeout(120_000),
  });
  if (res.status !== 201) throw new Error(`R2 rechazó la copia (${res.status})`);
}
