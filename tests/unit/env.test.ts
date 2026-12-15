import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/server/env";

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
      parseServerEnv({ CAPTURE_ENABLED: "true", DATABASE_URL: "postgres://academy_web:x@127.0.0.1:5432/db" }).CAPTURE_ENABLED,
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
});
