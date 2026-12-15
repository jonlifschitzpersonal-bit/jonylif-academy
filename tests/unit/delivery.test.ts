import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { sessionCookie, sessionCookieName, sessionTokenFrom } from "@/server/delivery/cookie";
import { guideCsp, inlineScriptHashes } from "@/server/delivery/guide-csp";
import { handleDeliveryFile, type DeliveryDeps } from "@/server/delivery/http";
import { DeliveryFileError, filesystemStorage, readVerified, storageFromDir } from "@/server/delivery/storage";
import { parseServerEnv } from "@/server/env";
import { DELIVERY_ENV, FIXTURE_DELIVERY, FIXTURE_DIR } from "../fixtures/delivery";

/** DEV-11 sin base de datos: almacenamiento verificado, CSP de la guía, cookie, configuración y gate del handler. */
const TOKEN = "A".repeat(43);
const DB = "postgres://academy_web:x@127.0.0.1:5432/db";

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    return e instanceof DeliveryFileError ? e.code : "otro";
  }
}

describe("almacenamiento privado con verificación (BE-14)", () => {
  const tmp = mkdtempSync(join(tmpdir(), "entrega-"));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it("entrega el fixture sintético solo si tamaño y SHA-256 coinciden con el manifiesto", async () => {
    const storage = filesystemStorage(FIXTURE_DIR);
    for (const format of ["pdf", "html"] as const) {
      const body = await readVerified(storage, FIXTURE_DELIVERY, format);
      expect(body.length).toBe(FIXTURE_DELIVERY[format].bytes);
      expect(createHash("sha256").update(body).digest("hex")).toBe(FIXTURE_DELIVERY[format].sha256);
    }
  });

  it("un archivo alterado, de otro tamaño o ausente es un error, nunca un envío", async () => {
    const dir = join(tmp, "R00", "0.0.0-fixture");
    mkdirSync(dir, { recursive: true });
    const storage = filesystemStorage(tmp);
    // Mismo tamaño, contenido distinto → checksum.
    writeFileSync(join(dir, "guia-fixture.pdf"), Buffer.alloc(FIXTURE_DELIVERY.pdf.bytes, 0x41));
    expect(await code(readVerified(storage, FIXTURE_DELIVERY, "pdf"))).toBe("checksum");
    // Más grande que el manifiesto → tamaño (no se lee entero).
    writeFileSync(join(dir, "guia-fixture.html"), Buffer.alloc(FIXTURE_DELIVERY.html.bytes + 1, 0x41));
    expect(await code(readVerified(storage, FIXTURE_DELIVERY, "html"))).toBe("size");
    // Más chico → tamaño.
    writeFileSync(join(dir, "guia-fixture.html"), "x");
    expect(await code(readVerified(storage, FIXTURE_DELIVERY, "html"))).toBe("size");
    // Versión sin archivos → ausente.
    expect(await code(readVerified(storage, { ...FIXTURE_DELIVERY, version: "9.9.9" }, "pdf"))).toBe("missing");
  });

  it("no hay path traversal: nombres con rutas o ids/versiones fuera de patrón se rechazan antes de abrir nada", async () => {
    const storage = filesystemStorage(FIXTURE_DIR);
    expect(await code(storage.read("R00", "0.0.0-fixture", "../../delivery.ts", 10_000))).toBe("config");
    expect(await code(storage.read("R00", "..", "guia-fixture.pdf", 10_000))).toBe("config");
    expect(await code(storage.read("../R00", "0.0.0-fixture", "guia-fixture.pdf", 10_000))).toBe("config");
    expect(await code(storage.read("R00", "0.0.0-fixture", "a/b.pdf", 10_000))).toBe("config");
  });

  it("la carpeta privada no puede estar dentro de la app ni contenerla", () => {
    const app = resolve("D:/srv/app");
    expect(() => storageFromDir(app, app)).toThrow(DeliveryFileError);
    expect(() => storageFromDir(join(app, "public"), app)).toThrow(DeliveryFileError);
    expect(() => storageFromDir(resolve("D:/srv"), app)).toThrow(DeliveryFileError);
    expect(() => storageFromDir(resolve("D:/privado/entregas"), app)).not.toThrow();
  });
});

describe("CSP de la guía HTML (ADR-0013 §5)", () => {
  it("permite solo los scripts en línea del archivo verificado, por hash, en un sandbox sin mismo origen", () => {
    const html = Buffer.from(`<p>x</p><script>alert(1)</script><script src="https://evil.example/x.js"></script>`);
    const csp = guideCsp(html);
    const expected = createHash("sha256").update("alert(1)").digest("base64");
    expect(inlineScriptHashes(html.toString())).toEqual([`'sha256-${expected}'`]);
    expect(csp).toContain(`script-src 'sha256-${expected}'`);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).not.toMatch(/https?:/);
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it("sin scripts, no habilita ninguno", () => {
    const csp = guideCsp(Buffer.from("<p>sin scripts</p>"));
    expect(csp).toContain("script-src 'none'");
    expect(csp).not.toContain("allow-scripts");
  });
});

describe("cookie de la sesión de descarga", () => {
  it("HttpOnly, SameSite=Strict, Path del roadmap y Max-Age; Secure y __Secure- solo en HTTPS", () => {
    const local = sessionCookie("http://localhost:3000", TOKEN, 900);
    expect(local).toBe(`ja_r00=${TOKEN}; Path=/recursos/roadmap; Max-Age=900; HttpOnly; SameSite=Strict`);
    const prod = sessionCookie("https://academia.example", TOKEN, 900);
    expect(prod).toMatch(/^__Secure-ja_r00=/);
    expect(prod).toContain("; Secure");
  });

  it("solo lee la cookie propia y con forma de credencial", () => {
    const origin = "https://academia.example";
    const name = sessionCookieName(origin);
    expect(sessionTokenFrom(`otra=1; ${name}=${TOKEN}`, origin)).toBe(TOKEN);
    expect(sessionTokenFrom(`ja_r00=${TOKEN}`, origin)).toBeNull(); // sin prefijo en HTTPS
    expect(sessionTokenFrom(`${name}=corto`, origin)).toBeNull();
    expect(sessionTokenFrom(null, origin)).toBeNull();
  });
});

describe("configuración de la entrega (fail closed)", () => {
  it("la entrega exige almacenamiento privado con ruta absoluta; la sesión es breve", () => {
    expect(() => parseServerEnv({ ROADMAP_DELIVERY_ENABLED: "true", DATABASE_URL: DB })).toThrow(/STORAGE_MODE=filesystem/);
    expect(() => parseServerEnv({ STORAGE_MODE: "filesystem" })).toThrow(/DELIVERY_FILES_DIR/);
    expect(() => parseServerEnv({ STORAGE_MODE: "filesystem", DELIVERY_FILES_DIR: "relativa/entregas" })).toThrow(/absoluta/);
    expect(() => parseServerEnv({ STORAGE_MODE: "supabase" })).toThrow();
    expect(() => parseServerEnv({ ACCESS_SESSION_TTL_MINUTES: "120" })).toThrow(/60/);
    const env = parseServerEnv({ ...DELIVERY_ENV, DATABASE_URL: DB });
    expect(env).toMatchObject({ STORAGE_MODE: "filesystem", ACCESS_SESSION_TTL_MINUTES: 15 });
  });
});

describe("GET /recursos/roadmap/guia|descarga — gate y sesión (BE-13)", () => {
  function deps(over: Partial<DeliveryDeps> & { envVars?: Record<string, string> } = {}) {
    const query = vi.fn(async () => {
      throw new Error("no debería consultar la base");
    });
    const log = vi.fn();
    const d: DeliveryDeps = {
      env: () => parseServerEnv({ ...DELIVERY_ENV, DATABASE_URL: DB, APP_ORIGIN: "https://academia.example", ...over.envVars }),
      db: () => ({ query }) as unknown as Db,
      delivery: FIXTURE_DELIVERY,
      storage: () => filesystemStorage(FIXTURE_DIR),
      log,
      ...over,
    };
    return { d, query, log };
  }
  const req = (cookie?: string) =>
    new Request("https://academia.example/recursos/roadmap/descarga", cookie ? { headers: { cookie } } : {});

  it("gate cerrado (sin entrega aprobada, flag apagado o configuración inválida): 404 privado, sin tocar la base", async () => {
    for (const d of [
      deps({ delivery: null }).d,
      deps({ envVars: { ROADMAP_DELIVERY_ENABLED: "false" } }).d,
      deps({ env: () => parseServerEnv({ STORAGE_MODE: "filesystem" }) }).d,
    ]) {
      const r = await handleDeliveryFile(req(`__Secure-ja_r00=${TOKEN}`), "pdf", d);
      expect(r.status).toBe(404);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("x-robots-tag")).toContain("noindex");
    }
  });

  it("sin cookie (o con una que no tiene forma de credencial): 303 a la página de estado, sin archivo ni consulta", async () => {
    const { d, query } = deps();
    for (const r of [await handleDeliveryFile(req(), "pdf", d), await handleDeliveryFile(req("__Secure-ja_r00=x"), "html", d)]) {
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe("https://academia.example/recursos/roadmap/gracias");
      expect(r.headers.get("content-type")).toBeNull();
      expect(r.body).toBeNull();
    }
    expect(query).not.toHaveBeenCalled();
  });

  it("base caída: 303 a la página de estado y registro sin datos", async () => {
    const { d, log } = deps();
    const r = await handleDeliveryFile(req(`__Secure-ja_r00=${TOKEN}`), "pdf", d);
    expect(r.status).toBe(303);
    expect(log).toHaveBeenCalledWith("delivery.db_error", { code: "unknown" });
    expect(JSON.stringify(log.mock.calls)).not.toContain(TOKEN);
  });
});
