/**
 * Copia cifrada de la base de la academia (DEV-16, ADR-0021). Una corrida, una copia; la programa un timer.
 *   APP_ENV=staging BACKUP_DATABASE_URL=... BACKUP_PUBLIC_KEY_FILE=/ruta/clave.pub.pem [BACKUP_INTAKE_URL=... BACKUP_INTAKE_TOKEN=...]
 *   [BACKUP_LOCAL_DIR=/ruta] npm run db:backup
 * - Lee con un rol de solo lectura (hereda de academy_backup) en una sola transacción.
 * - Cifra con la clave PÚBLICA: este proceso no puede abrir las copias que escribe.
 * - Destinos: R2 por el Worker de recepción (daily/ y, los domingos UTC, weekly/) y/o una carpeta local. Al menos uno.
 * - No lee la configuración de la app: su unidad tiene un archivo propio, sin las claves de la app.
 * Solo imprime contadores, tamaño, duración y la huella de la clave: nunca datos ni credenciales.
 * Códigos: 0 copia hecha · 1 falló · 2 sin configuración (no hace nada).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { encryptBackup, keyId, loadPublicKey } from "../src/server/backup/crypto.ts";
import { exportSnapshot, schemaVersion } from "../src/server/backup/snapshot.ts";
import { intakeConfigFromEnv, objectKeys, uploadBackup } from "../src/server/backup/storage.ts";
import { createDb } from "../src/server/db/client.ts";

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

const appEnv = process.env.APP_ENV ?? "";
if (!["local", "ci", "staging", "production"].includes(appEnv)) fail(2, "APP_ENV debe ser local, ci, staging o production.");

let intake: ReturnType<typeof intakeConfigFromEnv>;
let publicKey: ReturnType<typeof loadPublicKey>;
try {
  intake = intakeConfigFromEnv(process.env);
  publicKey = loadPublicKey(readFileSync(keyFile!, "utf8"));
} catch (e) {
  fail(2, (e as Error).message);
}
if (!intake! && !localDir) fail(2, "Sin destino: configurá BACKUP_INTAKE_* o BACKUP_LOCAL_DIR.");

const db = createDb(url!, { max: 1 });
try {
  const client = await db.connect();
  let snap;
  try {
    snap = await exportSnapshot(client, appEnv);
  } finally {
    client.release();
  }
  const schema = schemaVersion(snap);
  const plain = Buffer.from(JSON.stringify(snap), "utf8");
  const file = encryptBackup(plain, publicKey!, { createdAt: snap.createdAt, env: appEnv, schema });
  const stamp = snap.createdAt.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const name = `academy-${appEnv}-${stamp}-s${schema}.jlab`;
  const destinations: string[] = [];
  if (localDir) {
    // wx: nunca pisa una copia existente.
    writeFileSync(join(localDir, name), file, { flag: "wx", mode: 0o600 });
    destinations.push("local");
  }
  if (intake!) {
    for (const key of objectKeys(name, new Date(snap.createdAt))) {
      await uploadBackup(intake, key, new Uint8Array(file));
      destinations.push(`r2:${key.split("/")[0]}`);
    }
  }
  const rows = Object.values(snap.tables).reduce((n, t) => n + t.length, 0);
  console.log(
    JSON.stringify({
      event: "backup.run",
      env: appEnv,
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
