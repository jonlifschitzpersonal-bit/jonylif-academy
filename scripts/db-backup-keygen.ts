/**
 * Genera el par de claves de las copias (DEV-16, ADR-0021). Se corre UNA vez, en la PC del propietario:
 *   [BACKUP_KEY_PASSPHRASE=...] npm run db:backup-keygen -- <carpeta absoluta fuera del repo>
 * - `academy-backup-<huella>.pub.pem`: va al servidor (BACKUP_PUBLIC_KEY_FILE). No es secreta.
 * - `academy-backup-<huella>.key.pem`: la privada. Nunca va al VPS, al repo ni al chat. Guardala también en tu
 *   gestor de contraseñas: sin ella las copias no se pueden abrir. Con frase de paso, queda cifrada.
 * No pisa archivos existentes.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generateBackupKeys } from "../src/server/backup/crypto.ts";

const dir = process.argv[2];
const repo = fileURLToPath(new URL("../", import.meta.url));
if (!dir || !isAbsolute(dir)) {
  console.error("Uso: npm run db:backup-keygen -- <carpeta absoluta fuera del repo>");
  process.exit(2);
}
const rel = relative(repo, resolve(dir));
if (!rel.startsWith("..") && !isAbsolute(rel)) {
  console.error("La carpeta está dentro del repo (que es público): elegí una fuera.");
  process.exit(2);
}
const passphrase = process.env.BACKUP_KEY_PASSPHRASE || undefined;
if (passphrase !== undefined && passphrase.length < 12) {
  console.error("La frase de paso debe tener al menos 12 caracteres.");
  process.exit(2);
}
const keys = generateBackupKeys(passphrase);
mkdirSync(dir, { recursive: true });
const pub = join(dir, `academy-backup-${keys.keyId}.pub.pem`);
const priv = join(dir, `academy-backup-${keys.keyId}.key.pem`);
writeFileSync(pub, keys.publicPem, { flag: "wx", mode: 0o644 });
writeFileSync(priv, keys.privatePem, { flag: "wx", mode: 0o600 });
console.log(JSON.stringify({ event: "backup.keygen", keyId: keys.keyId, protectedWithPassphrase: Boolean(passphrase), pub, priv }));
