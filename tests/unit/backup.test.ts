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
import { backupFileName, intakeConfigFromEnv, objectKeys, uploadBackup } from "@/server/backup/storage";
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

describe("destino: Worker de recepción en R2", () => {
  const ENV = {
    BACKUP_INTAKE_URL: "https://jonylif-academy-backup-intake.cuenta.workers.dev",
    BACKUP_INTAKE_TOKEN: "t".repeat(43),
  };
  const KEY = "daily/academy-staging-20261216T201503Z-s0006.jlab";

  it("sin variables no hay destino; a medias o con valores raros es un error", () => {
    expect(intakeConfigFromEnv({})).toBeNull();
    expect(() => intakeConfigFromEnv({ BACKUP_INTAKE_URL: ENV.BACKUP_INTAKE_URL })).toThrow(/incompleto/);
    expect(() => intakeConfigFromEnv({ ...ENV, BACKUP_INTAKE_URL: "http://otro.example" })).toThrow(/workers\.dev/);
    expect(() => intakeConfigFromEnv({ ...ENV, BACKUP_INTAKE_TOKEN: "corto" })).toThrow(/43/);
    expect(intakeConfigFromEnv(ENV)).toEqual({ url: ENV.BACKUP_INTAKE_URL, token: ENV.BACKUP_INTAKE_TOKEN });
  });

  it("el nombre real de una copia (con la hora en mayúsculas) pasa por todo el camino", () => {
    // 2026-12-16: la primera copia en el VPS falló porque el control de nombres solo aceptaba minúsculas.
    const name = backupFileName("staging", "2026-12-16T20:15:03.123Z", "0006");
    expect(name).toBe("academy-staging-20261216T201503Z-s0006.jlab");
    expect(objectKeys(name, new Date("2026-12-16T20:15:03Z"))).toEqual([`daily/${name}`]);
    expect(objectKeys(name, new Date("2026-12-20T06:30:00Z"))).toEqual([`daily/${name}`, `weekly/${name}`]);
    expect(() => objectKeys("../fuera", new Date())).toThrow();
    expect(() => objectKeys("academy-staging-x.jlab", new Date())).toThrow();
    expect(() => backupFileName("../x", "2026-12-16T20:15:03.123Z", "0006")).toThrow();
  });

  it("sube con el token y exige 201; los errores no llevan el token ni el cuerpo", async () => {
    const cfg = intakeConfigFromEnv(ENV)!;
    const seen: { url: string; init: RequestInit }[] = [];
    const ok = (async (url: string, init: RequestInit) => (seen.push({ url, init }), new Response(null, { status: 201 }))) as unknown as typeof fetch;
    await uploadBackup(cfg, KEY, new Uint8Array([1, 2, 3]), ok);
    expect(seen[0]!.url).toBe(`${ENV.BACKUP_INTAKE_URL}/${KEY}`);
    expect(seen[0]!.init.method).toBe("PUT");
    expect((seen[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${ENV.BACKUP_INTAKE_TOKEN}`);

    const exists = (async () => new Response("secreto", { status: 412 })) as unknown as typeof fetch;
    const err = await uploadBackup(cfg, KEY, new Uint8Array([1]), exists).catch((e: Error) => e);
    expect((err as Error).message).toBe("R2 rechazó la copia (412)");
    const okButNotCreated = (async () => new Response(null, { status: 200 })) as unknown as typeof fetch;
    await expect(uploadBackup(cfg, KEY, new Uint8Array([1]), okButNotCreated)).rejects.toThrow(/200/);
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
