import { AwsClient } from "aws4fetch";

/**
 * Destino externo de las copias (DEV-16, ADR-0021): un bucket de Cloudflare R2 solo de la academia, por su API
 * compatible con S3. El token solo tiene permiso sobre ese bucket. Las copias ya van cifradas: quien lea el bucket
 * no puede abrirlas sin la clave privada, que no está en el VPS.
 *
 * Retención por prefijo, con reglas de ciclo de vida del bucket (no las borra este código):
 *   daily/  → 7 días;   weekly/ → 28 días (una copia por semana, la del domingo UTC).
 */
export type R2Config = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string };

const ENDPOINT_RE = /^https:\/\/[a-f0-9]{32}\.r2\.cloudflarestorage\.com$/;
const BUCKET_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const OBJECT_RE = /^(daily|weekly)\/[a-z0-9._-]{8,128}$/;

export function r2ConfigFromEnv(env: Record<string, string | undefined>): R2Config | null {
  const endpoint = env.BACKUP_R2_ENDPOINT || undefined;
  const bucket = env.BACKUP_R2_BUCKET || undefined;
  const accessKeyId = env.BACKUP_R2_ACCESS_KEY_ID || undefined;
  const secretAccessKey = env.BACKUP_R2_SECRET_ACCESS_KEY || undefined;
  const given = [endpoint, bucket, accessKeyId, secretAccessKey].filter(Boolean).length;
  if (given === 0) return null;
  if (given !== 4) throw new Error("R2 incompleto: hacen falta BACKUP_R2_ENDPOINT, _BUCKET, _ACCESS_KEY_ID y _SECRET_ACCESS_KEY");
  if (!ENDPOINT_RE.test(endpoint!)) throw new Error("BACKUP_R2_ENDPOINT debe ser https://<cuenta>.r2.cloudflarestorage.com");
  if (!BUCKET_RE.test(bucket!)) throw new Error("BACKUP_R2_BUCKET no es un nombre de bucket válido");
  return { endpoint: endpoint!, bucket: bucket!, accessKeyId: accessKeyId!, secretAccessKey: secretAccessKey! };
}

/** Nombres de los objetos de una copia: siempre la diaria y, los domingos UTC, también la semanal. */
export function objectKeys(fileName: string, now: Date): string[] {
  const keys = [`daily/${fileName}`];
  if (now.getUTCDay() === 0) keys.push(`weekly/${fileName}`);
  for (const k of keys) if (!OBJECT_RE.test(k)) throw new Error("Nombre de copia inválido");
  return keys;
}

/**
 * Sube sin pisar: `If-None-Match: *` hace que R2 rechace (412) si ya existe un objeto con ese nombre.
 * Lanza sin incluir credenciales ni el cuerpo de la respuesta.
 */
export async function uploadBackup(
  cfg: R2Config,
  key: string,
  body: Uint8Array<ArrayBuffer>,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  if (!OBJECT_RE.test(key)) throw new Error("Nombre de copia inválido");
  const client = new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    service: "s3",
    region: "auto",
  });
  const url = `${cfg.endpoint}/${cfg.bucket}/${key}`;
  // Se firma la petición (SigV4) y se envía con el fetch recibido, que en las pruebas es uno falso.
  const signed = await client.sign(url, {
    method: "PUT",
    body,
    headers: { "content-type": "application/octet-stream", "if-none-match": "*" },
  });
  const res = await fetchImpl(signed);
  if (!res.ok) throw new Error(`R2 rechazó la copia (${res.status})`);
}
