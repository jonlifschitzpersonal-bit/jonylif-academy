/**
 * Copia cifrada de la base de la academia (DEV-16, ADR-0021). Una corrida, una copia; la programa un timer.
 *   BACKUP_DATABASE_URL=... BACKUP_PUBLIC_KEY_FILE=/ruta/clave.pub.pem [BACKUP_R2_*] [BACKUP_LOCAL_DIR=/ruta] npm run db:backup
 * - Lee con un rol de solo lectura (hereda de academy_backup) en una sola transacción.
 * - Cifra con la clave PÚBLICA: este proceso no puede abrir las copias que escribe.
 * - Destinos: R2 (daily/ y, los domingos UTC, weekly/) y/o una carpeta local. Al menos uno.
 * Solo imprime contadores, tamaño, duración y la huella de la clave: nunca datos ni credenciales.
 * Códigos: 0 copia hecha · 1 falló · 2 sin configuración (no hace nada).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { encryptBackup, keyId, loadPublicKey } from "../src/server/backup/crypto.ts";
import { exportSnapshot, schemaVersion } from "../src/server/backup/snapshot.ts";
import { objectKeys, r2ConfigFromEnv, uploadBackup } from "../src/server/backup/storage.ts";
import { createDb } from "../src/server/db/client.ts";
import { parseServerEnv } from "../src/server/env.ts";

const started = Date.now();
const fail = (code: 1 | 2, msg: string): never => {
  console.error(JSON.stringify({ event: code === 2 ? "backup.skipped" : "backup.error", reason: msg }));
  process.exit(code);
};

const url = process.env.BACKUP_DATABASE_URL;
const keyFile = process.env.BACKUP_PUBLIC_KEY_FILE;
const localDir = process.env.BACKUP_LOCAL_DIR || undefined;
if (!url || !keyFile) fail(2, "Faltan BACKUP_DATABASE_URL o BACKUP_PUBLIC_KEY_FILE.");
if (!isAbsolute(keyFile!)) fail(2, "BACKUP_PUBLIC_KEY_FILE debe ser una ruta absoluta.");
if (localDir && !isAbsolute(localDir)) fail(2, "BACKUP_LOCAL_DIR debe ser una ruta absoluta.");

let env: ReturnType<typeof parseServerEnv>;
let r2: ReturnType<typeof r2ConfigFromEnv>;
let publicKey: ReturnType<typeof loadPublicKey>;
try {
  env = parseServerEnv({ ...process.env, DATABASE_URL: undefined });
  r2 = r2ConfigFromEnv(process.env);
  publicKey = loadPublicKey(readFileSync(keyFile!, "utf8"));
} catch (e) {
  fail(2, (e as Error).message);
}
if (!r2! && !localDir) fail(2, "Sin destino: configurá BACKUP_R2_* o BACKUP_LOCAL_DIR.");

const db = createDb(url!, { max: 1 });
try {
  const client = await db.connect();
  let snap;
  try {
    snap = await exportSnapshot(client, env!.APP_ENV);
  } finally {
    client.release();
  }
  const schema = schemaVersion(snap);
  const plain = Buffer.from(JSON.stringify(snap), "utf8");
  const file = encryptBackup(plain, publicKey!, { createdAt: snap.createdAt, env: env!.APP_ENV, schema });
  const stamp = snap.createdAt.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const name = `academy-${env!.APP_ENV}-${stamp}-s${schema}.jlab`;
  const destinations: string[] = [];
  if (localDir) {
    // wx: nunca pisa una copia existente.
    writeFileSync(join(localDir, name), file, { flag: "wx", mode: 0o600 });
    destinations.push("local");
  }
  if (r2!) {
    for (const key of objectKeys(name, new Date(snap.createdAt))) {
      await uploadBackup(r2, key, new Uint8Array(file));
      destinations.push(`r2:${key.split("/")[0]}`);
    }
  }
  const rows = Object.values(snap.tables).reduce((n, t) => n + t.length, 0);
  console.log(
    JSON.stringify({
      event: "backup.run",
      env: env!.APP_ENV,
      schema,
      keyId: keyId(publicKey!),
      rows,
      bytes: file.length,
      destinations,
      ms: Date.now() - started,
    }),
  );
} catch (e) {
  const code = (e as { code?: unknown }).code;
  console.error(
    JSON.stringify({
      event: "backup.error",
      code: typeof code === "string" ? code : "unknown",
      // Mensajes propios (sin credenciales); los de pg pueden traer datos de conexión: solo el código.
      reason: e instanceof Error && /^(R2|Nombre|Metadato)/.test(e.message) ? e.message : undefined,
    }),
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
