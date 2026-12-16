import {
  constants,
  createCipheriv,
  createDecipheriv,
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  privateDecrypt,
  publicEncrypt,
  randomBytes,
  type KeyObject,
} from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/**
 * Sobre cifrado de las copias (DEV-16, ADR-0021). Cifrado híbrido:
 * - una clave AES-256-GCM nueva por copia cifra el contenido (comprimido con gzip);
 * - esa clave viaja envuelta con la clave pública RSA-4096 (OAEP, SHA-256).
 * El servidor que hace las copias solo tiene la clave pública: puede escribirlas pero no leerlas. La privada la
 * guarda el propietario fuera del VPS y del repo.
 *
 * Formato: `JLAB1\n` + largo del encabezado (uint32 BE) + encabezado JSON + texto cifrado. El encabezado no lleva
 * datos de personas; sus campos van autenticados (AAD), así que cambiarlos rompe el descifrado.
 */
const MAGIC = Buffer.from("JLAB1\n", "utf8");
const ALG = "RSA-OAEP-256/A256GCM" as const;

export type BackupHeader = {
  v: 1;
  alg: typeof ALG;
  keyId: string;
  createdAt: string;
  env: string;
  schema: string;
  wrappedKey: string;
  iv: string;
  tag: string;
};
export type BackupMeta = Pick<BackupHeader, "createdAt" | "env" | "schema">;

/** Huella corta de la clave pública (SPKI DER): identifica qué privada abre una copia sin revelar nada. */
export function keyId(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  return createHash("sha256").update(der).digest("hex").slice(0, 16);
}

export function generateBackupKeys(passphrase?: string): { publicPem: string; privatePem: string; keyId: string } {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 4096 });
  const privatePem = privateKey.export(
    passphrase
      ? { type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase }
      : { type: "pkcs8", format: "pem" },
  ) as string;
  return { publicPem: publicKey.export({ type: "spki", format: "pem" }) as string, privatePem, keyId: keyId(publicKey) };
}

export function loadPublicKey(pem: string): KeyObject {
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "rsa" || (key.asymmetricKeyDetails?.modulusLength ?? 0) < 3072) {
    throw new Error("La clave pública de copias debe ser RSA de al menos 3072 bits");
  }
  return key;
}

export function loadPrivateKey(pem: string, passphrase?: string): KeyObject {
  try {
    return createPrivateKey(passphrase ? { key: pem, passphrase } : pem);
  } catch {
    // El detalle de OpenSSL no ayuda a quien opera y no hay nada que registrar: se reemplaza por la causa probable.
    throw new Error("No se pudo abrir la clave privada: ¿falta la frase de paso o es incorrecta?");
  }
}

const aad = (h: Omit<BackupHeader, "wrappedKey" | "tag">) =>
  Buffer.from([MAGIC.toString("utf8").trim(), h.v, h.alg, h.keyId, h.createdAt, h.env, h.schema, h.iv].join("|"), "utf8");

const META_RE = { createdAt: /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/, env: /^[a-z]{2,16}$/, schema: /^\d{4}$/ };

export function encryptBackup(plain: Buffer, publicKey: KeyObject, meta: BackupMeta): Buffer {
  for (const k of Object.keys(META_RE) as (keyof typeof META_RE)[]) {
    if (!META_RE[k].test(meta[k])) throw new Error(`Metadato de copia inválido: ${k}`);
  }
  const dataKey = randomBytes(32);
  const iv = randomBytes(12);
  const base = { v: 1 as const, alg: ALG, keyId: keyId(publicKey), ...meta, iv: iv.toString("base64") };
  const cipher = createCipheriv("aes-256-gcm", dataKey, iv);
  cipher.setAAD(aad(base));
  const body = Buffer.concat([cipher.update(gzipSync(plain)), cipher.final()]);
  const wrappedKey = publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, dataKey);
  dataKey.fill(0);
  const header: BackupHeader = { ...base, wrappedKey: wrappedKey.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
  const headerBuf = Buffer.from(JSON.stringify(header), "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(headerBuf.length);
  return Buffer.concat([MAGIC, len, headerBuf, body]);
}

/** Lee el encabezado sin descifrar (para listar copias o elegir la clave). */
export function readBackupHeader(file: Buffer): { header: BackupHeader; body: Buffer } {
  if (file.length < MAGIC.length + 4 || !file.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error("No es una copia de la academia (formato desconocido)");
  }
  const len = file.readUInt32BE(MAGIC.length);
  const start = MAGIC.length + 4;
  if (len > 16 * 1024 || start + len > file.length) throw new Error("Encabezado de copia inválido");
  let header: BackupHeader;
  try {
    header = JSON.parse(file.subarray(start, start + len).toString("utf8")) as BackupHeader;
  } catch {
    throw new Error("Encabezado de copia inválido");
  }
  if (header.v !== 1 || header.alg !== ALG) throw new Error("Versión o algoritmo de copia no soportados");
  return { header, body: file.subarray(start + len) };
}

export function decryptBackup(file: Buffer, privateKey: KeyObject): { header: BackupHeader; plain: Buffer } {
  const { header, body } = readBackupHeader(file);
  const pub = createPublicKey(privateKey);
  if (keyId(pub) !== header.keyId) {
    throw new Error(`La copia se cifró con otra clave (${header.keyId}); esta es ${keyId(pub)}`);
  }
  let dataKey: Buffer;
  try {
    dataKey = privateDecrypt(
      { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
      Buffer.from(header.wrappedKey, "base64"),
    );
  } catch {
    throw new Error("No se pudo abrir la clave de la copia");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", dataKey, Buffer.from(header.iv, "base64"));
    decipher.setAAD(aad(header));
    decipher.setAuthTag(Buffer.from(header.tag, "base64"));
    const zipped = Buffer.concat([decipher.update(body), decipher.final()]);
    return { header, plain: gunzipSync(zipped) };
  } catch {
    throw new Error("La copia está dañada o fue modificada (no pasa la autenticación)");
  } finally {
    dataKey.fill(0);
  }
}
