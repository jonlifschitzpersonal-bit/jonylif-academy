import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/server/env";

const SECRET = "s".repeat(32);
const DB = "postgres://academy_web:x@127.0.0.1:5432/db";

describe("parseServerEnv", () => {
  it("por defecto desactiva todas las integraciones", () => {
    const env = parseServerEnv({});
    expect(env).toMatchObject({
      APP_ENV: "local",
      EMAIL_MODE: "fake",
      STORAGE_MODE: "disabled",
      CAPTURE_ENABLED: false,
      ROADMAP_DELIVERY_ENABLED: false,
      ANALYTICS_ENABLED: false,
      INDEXING_ENABLED: false,
    });
  });

  it("la indexación exige producción y un dominio https real", () => {
    expect(() => parseServerEnv({ INDEXING_ENABLED: "true" })).toThrow(/INDEXING_ENABLED/);
    expect(() =>
      parseServerEnv({ INDEXING_ENABLED: "true", APP_ENV: "production", APP_ORIGIN: "http://academia.example" }),
    ).toThrow(/https/);
    expect(() =>
      parseServerEnv({ INDEXING_ENABLED: "true", APP_ENV: "production", APP_ORIGIN: "https://localhost" }),
    ).toThrow(/INDEXING_ENABLED/);
    expect(
      parseServerEnv({ INDEXING_ENABLED: "true", APP_ENV: "production", APP_ORIGIN: "https://academia.example" })
        .INDEXING_ENABLED,
    ).toBe(true);
  });

  it("la captación y la entrega exigen DATABASE_URL de un rol no privilegiado", () => {
    expect(() => parseServerEnv({ CAPTURE_ENABLED: "true" })).toThrow(/DATABASE_URL/);
    expect(() => parseServerEnv({ ROADMAP_DELIVERY_ENABLED: "true", DATABASE_URL: "" })).toThrow(/DATABASE_URL/);
    for (const user of ["postgres", "postgres.abcdefgh", "service_role", "supabase_admin", "academy_app"]) {
      expect(() => parseServerEnv({ DATABASE_URL: `postgres://${user}:secreto@127.0.0.1:5432/db` })).toThrow(/rol privilegiado/);
    }
    expect(() => parseServerEnv({ DATABASE_URL: "mysql://app:x@127.0.0.1/db" })).toThrow(/postgres:\/\//);
    expect(() => parseServerEnv({ DATABASE_URL: "postgres://127.0.0.1/db" })).toThrow(/usuario/);
    expect(
      parseServerEnv({
        CAPTURE_ENABLED: "true",
        DATABASE_URL: "postgres://academy_web:x@127.0.0.1:5432/db",
        RATE_LIMIT_SECRET: SECRET,
      }).CAPTURE_ENABLED,
    ).toBe(true);
  });

  it("los errores de configuración nunca incluyen el valor de la credencial", () => {
    try {
      parseServerEnv({ DATABASE_URL: "postgres://postgres:Sup3rSecreto@127.0.0.1/db" });
      expect.unreachable();
    } catch (e) {
      expect((e as Error).message).not.toContain("Sup3rSecreto");
    }
  });

  it("falla cerrado si se pide correo real sin configuración", () => {
    expect(() => parseServerEnv({ EMAIL_MODE: "resend" })).toThrow(/RESEND_API_KEY/);
  });

  it("rechaza producción con correo fake y captación activa", () => {
    expect(() => parseServerEnv({ APP_ENV: "production", CAPTURE_ENABLED: "true" })).toThrow(/Producción/);
  });

  it("no acepta valores ambiguos en los flags", () => {
    expect(() => parseServerEnv({ CAPTURE_ENABLED: "yes" })).toThrow();
  });

  it("el mensaje de error no incluye valores de secretos", () => {
    const secret = "re_SINTETICO_no_es_real_123";
    try {
      parseServerEnv({ EMAIL_MODE: "resend", RESEND_API_KEY: secret });
    } catch (e) {
      expect(String(e)).not.toContain(secret);
      return;
    }
    throw new Error("se esperaba un error");
  });

  it("la captación exige RATE_LIMIT_SECRET suficiente", () => {
    expect(() => parseServerEnv({ CAPTURE_ENABLED: "true", DATABASE_URL: DB })).toThrow(/RATE_LIMIT_SECRET/);
    expect(() => parseServerEnv({ CAPTURE_ENABLED: "true", DATABASE_URL: DB, RATE_LIMIT_SECRET: "corto" })).toThrow(
      /RATE_LIMIT_SECRET/,
    );
  });

  it("sin verificación (DEV-10) la captación no se admite en staging ni producción", () => {
    for (const APP_ENV of ["staging", "production"]) {
      expect(() =>
        parseServerEnv({ APP_ENV, CAPTURE_ENABLED: "true", DATABASE_URL: DB, RATE_LIMIT_SECRET: SECRET, EMAIL_MODE: "fake" }),
      ).toThrow(/DEV-10/);
    }
    expect(parseServerEnv({ APP_ENV: "ci", CAPTURE_ENABLED: "true", DATABASE_URL: DB, RATE_LIMIT_SECRET: SECRET }).CAPTURE_ENABLED).toBe(
      true,
    );
  });

  it("límites por defecto y configurables; rechaza valores no enteros", () => {
    expect(parseServerEnv({})).toMatchObject({
      INTENT_LIMIT_PER_ORIGIN_10MIN: 10,
      INTENT_LIMIT_PER_EMAIL_HOUR: 5,
      INTENT_LIMIT_GLOBAL_DAY: 60,
    });
    expect(parseServerEnv({ INTENT_LIMIT_GLOBAL_DAY: "500" }).INTENT_LIMIT_GLOBAL_DAY).toBe(500);
    for (const v of ["0", "-1", "1.5", "abc"]) {
      expect(() => parseServerEnv({ INTENT_LIMIT_GLOBAL_DAY: v })).toThrow(/INTENT_LIMIT_GLOBAL_DAY/);
    }
  });

  it("la cabecera de IP de confianza debe ser un nombre de cabecera", () => {
    expect(parseServerEnv({ TRUSTED_IP_HEADER: "X-Real-IP" }).TRUSTED_IP_HEADER).toBe("x-real-ip");
    expect(() => parseServerEnv({ TRUSTED_IP_HEADER: "x real ip" })).toThrow(/TRUSTED_IP_HEADER/);
  });
});
