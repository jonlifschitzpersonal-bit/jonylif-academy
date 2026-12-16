import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptBackup,
  encryptBackup,
  generateBackupKeys,
  keyId,
  loadPrivateKey,
  loadPublicKey,
  readBackupHeader,
} from "@/server/backup/crypto";
import { objectKeys, r2ConfigFromEnv, uploadBackup } from "@/server/backup/storage";
import { maintenanceEnabled, maintenanceResponse } from "@/server/maintenance";

/** DEV-16, ADR-0021: copias cifradas, destino R2 y modo mantenimiento. Claves y datos sintéticos, sin red. */
const keys = generateBackupKeys();
const pub = loadPublicKey(keys.publicPem);
const priv = loadPrivateKey(keys.privatePem);
const META = { createdAt: "2026-12-16T03:00:00.000Z", env: "staging", schema: "0006" };
const PLAIN = Buffer.from(JSON.stringify({ hola: "dato sintético", n: 42 }));

describe("sobre cifrado de copias", () => {
  it("cifra y descifra; el archivo no contiene el texto en claro", () => {
    const file = encryptBackup(PLAIN, pub, META);
    expect(file.includes(Buffer.from("dato sintético"))).toBe(false);
    const { header, plain } = decryptBackup(file, priv);
    expect(plain.equals(PLAIN)).toBe(true);
    expect(header).toMatchObject({ v: 1, keyId: keys.keyId, ...META });
  });

  it("cada copia usa una clave y un IV nuevos", () => {
    const a = readBackupHeader(encryptBackup(PLAIN, pub, META)).header;
    const b = readBackupHeader(encryptBackup(PLAIN, pub, META)).header;
    expect(a.iv).not.toBe(b.iv);
    expect(a.wrappedKey).not.toBe(b.wrappedKey);
  });

  it("rechaza una copia con el contenido alterado", () => {
    const file = encryptBackup(PLAIN, pub, META);
    file[file.length - 1]! ^= 1;
    expect(() => decryptBackup(file, priv)).toThrow(/dañada o fue modificada/);
  });

  it("rechaza un encabezado alterado (metadatos autenticados)", () => {
    const file = encryptBackup(PLAIN, pub, META);
    const forged = Buffer.from(file.toString("latin1").replace('"env":"staging"', '"env":"stagino"'), "latin1");
    expect(() => decryptBackup(forged, priv)).toThrow(/dañada o fue modificada/);
  });

  it("con otra clave privada dice cuál hace falta", () => {
    const other = generateBackupKeys();
    const file = encryptBackup(PLAIN, pub, META);
    expect(() => decryptBackup(file, loadPrivateKey(other.privatePem))).toThrow(new RegExp(keys.keyId));
  });

  it("la clave privada con frase de paso solo abre con la frase", () => {
    const k = generateBackupKeys("una frase larga de prueba");
    expect(k.privatePem).toContain("ENCRYPTED PRIVATE KEY");
    expect(() => loadPrivateKey(k.privatePem)).toThrow(/frase de paso/);
    expect(() => loadPrivateKey(k.privatePem, "otra frase equivocada")).toThrow(/frase de paso/);
    const file = encryptBackup(PLAIN, loadPublicKey(k.publicPem), META);
    expect(decryptBackup(file, loadPrivateKey(k.privatePem, "una frase larga de prueba")).plain.equals(PLAIN)).toBe(true);
  });

  it("no acepta claves públicas débiles ni metadatos fuera de formato", () => {
    const weak = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey.export({ type: "spki", format: "pem" }) as string;
    expect(() => loadPublicKey(weak)).toThrow(/3072/);
    expect(() => encryptBackup(PLAIN, pub, { ...META, env: "../x" })).toThrow(/env/);
    expect(() => encryptBackup(PLAIN, pub, { ...META, schema: "6" })).toThrow(/schema/);
  });

  it("rechaza archivos que no son copias", () => {
    expect(() => readBackupHeader(Buffer.from("PGDMP"))).toThrow(/formato desconocido/);
    expect(keyId(pub)).toMatch(/^[a-f0-9]{16}$/);
  });
});

describe("destino R2", () => {
  const ENV = {
    BACKUP_R2_ENDPOINT: `https://${"a".repeat(32)}.r2.cloudflarestorage.com`,
    BACKUP_R2_BUCKET: "jonylif-academy-backups",
    BACKUP_R2_ACCESS_KEY_ID: "AKIDPRUEBA",
    BACKUP_R2_SECRET_ACCESS_KEY: "secreto-de-prueba",
  };

  it("sin variables no hay destino; a medias o con valores raros es un error", () => {
    expect(r2ConfigFromEnv({})).toBeNull();
    expect(() => r2ConfigFromEnv({ BACKUP_R2_BUCKET: "x" })).toThrow(/incompleto/);
    expect(() => r2ConfigFromEnv({ ...ENV, BACKUP_R2_ENDPOINT: "http://otro.example" })).toThrow(/ENDPOINT/);
    expect(() => r2ConfigFromEnv({ ...ENV, BACKUP_R2_BUCKET: "Mayus" })).toThrow(/bucket/);
    expect(r2ConfigFromEnv(ENV)).toMatchObject({ bucket: "jonylif-academy-backups" });
  });

  it("diaria siempre; semanal solo los domingos UTC", () => {
    expect(objectKeys("academy-staging-x.jlab", new Date("2026-12-16T03:00:00Z"))).toEqual(["daily/academy-staging-x.jlab"]);
    expect(objectKeys("academy-staging-x.jlab", new Date("2026-12-20T03:00:00Z"))).toEqual([
      "daily/academy-staging-x.jlab",
      "weekly/academy-staging-x.jlab",
    ]);
    expect(() => objectKeys("../fuera", new Date())).toThrow();
  });

  it("sube firmado (SigV4), sin pisar y sin filtrar la clave en errores", async () => {
    const cfg = r2ConfigFromEnv(ENV)!;
    const seen: Request[] = [];
    const ok = (async (r: Request) => (seen.push(r), new Response(null, { status: 200 }))) as typeof fetch;
    await uploadBackup(cfg, "daily/academy-staging-x.jlab", new Uint8Array([1, 2, 3]), ok);
    const req = seen[0]!;
    expect(req.method).toBe("PUT");
    expect(req.url).toBe(`${ENV.BACKUP_R2_ENDPOINT}/jonylif-academy-backups/daily/academy-staging-x.jlab`);
    expect(req.headers.get("if-none-match")).toBe("*");
    expect(req.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIDPRUEBA\/\d{8}\/auto\/s3\/aws4_request/);
    expect(req.headers.get("authorization")).not.toContain("secreto-de-prueba");

    const denied = (async () => new Response("<Error>secreto</Error>", { status: 412 })) as typeof fetch;
    await expect(uploadBackup(cfg, "daily/academy-staging-x.jlab", new Uint8Array([1]), denied)).rejects.toThrow(/^R2 rechazó la copia \(412\)$/);
    await expect(uploadBackup(cfg, "otro/x.jlab", new Uint8Array([1]), ok)).rejects.toThrow(/inválido/);
  });
});

describe("modo mantenimiento", () => {
  it("solo con MAINTENANCE_MODE=true", () => {
    expect(maintenanceEnabled({})).toBe(false);
    expect(maintenanceEnabled({ MAINTENANCE_MODE: "1" })).toBe(false);
    expect(maintenanceEnabled({ MAINTENANCE_MODE: "true" })).toBe(true);
  });

  it("páginas: 503 neutro, sin caché, sin indexar y sin formularios ni recursos externos", async () => {
    const r = maintenanceResponse("/curso/claude-code");
    expect(r.status).toBe(503);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("retry-after")).toBe("600");
    expect(r.headers.get("x-robots-tag")).toBe("noindex");
    const html = await r.text();
    expect(html).toContain('<html lang="es">');
    expect(html).toContain("<h1>");
    expect(html).not.toMatch(/<form|<script|src=|href=|#[0-9a-f]{3,6}\b/i);
  });

  it("API: 503 en JSON", async () => {
    const r = maintenanceResponse("/api/intents");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "maintenance" });
    expect(maintenanceResponse("/apiario").headers.get("content-type")).toMatch(/html/);
  });
});
