import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/server/env";

const SECRET = "s".repeat(32);
const DB = "postgres://academy_web:x@127.0.0.1:5432/db";
const KEY = Buffer.alloc(32, 1).toString("base64");
// Staging exige Cloudflare Access en el origen (DEV-15, ADR-0018). Valores sintéticos.
const ACCESS = { ACCESS_ENFORCED: "true", ACCESS_TEAM_DOMAIN: "https://equipo-prueba.cloudflareaccess.com", ACCESS_AUD: "a".repeat(64) };

describe("parseServerEnv", () => {
  it("por defecto desactiva todas las integraciones", () => {
    const env = parseServerEnv({});
    expect(env).toMatchObject({
      APP_ENV: "local",
      EMAIL_MODE: "fake",
      STORAGE_MODE: "disabled",
      CAPTURE_ENABLED: false,
      ROADMAP_DELIVERY_ENABLED: false,
      MARKETING_ENABLED: false,
      ANALYTICS_ENABLED: false,
      INDEXING_ENABLED: false,
    });
  });

  it("DEV-12: novedades apagadas por defecto; enlace de baja de un año, con tope de 730 días", () => {
    const env = parseServerEnv({});
    expect(env).toMatchObject({ MARKETING_ENABLED: false, UNSUBSCRIBE_TTL_DAYS: 365, PREFERENCES_LIMIT_PER_ORIGIN_10MIN: 30 });
    expect(parseServerEnv({ UNSUBSCRIBE_TTL_DAYS: "90" }).UNSUBSCRIBE_TTL_DAYS).toBe(90);
    expect(() => parseServerEnv({ UNSUBSCRIBE_TTL_DAYS: "731" })).toThrow(/UNSUBSCRIBE_TTL_DAYS/);
    expect(() => parseServerEnv({ MARKETING_ENABLED: "1" })).toThrow();
  });

  it("DEV-15: staging exige Cloudflare Access en el origen, con equipo y audiencia válidos", () => {
    expect(parseServerEnv({}).ACCESS_ENFORCED).toBe(false);
    expect(() => parseServerEnv({ APP_ENV: "staging" })).toThrow(/staging exige Cloudflare Access/);
    expect(parseServerEnv({ ...ACCESS, APP_ENV: "staging" }).ACCESS_ENFORCED).toBe(true);
    expect(() => parseServerEnv({ ACCESS_ENFORCED: "true" })).toThrow(/ACCESS_TEAM_DOMAIN y ACCESS_AUD/);
    for (const bad of ["http://x.cloudflareaccess.com", "https://x.cloudflareaccess.com/", "https://evil.example", "https://x.cloudflareaccess.com.evil.example"]) {
      expect(() => parseServerEnv({ ...ACCESS, ACCESS_TEAM_DOMAIN: bad })).toThrow(/ACCESS_TEAM_DOMAIN/);
    }
    expect(() => parseServerEnv({ ...ACCESS, ACCESS_AUD: "A".repeat(64) })).toThrow(/ACCESS_AUD/);
    // Producción puede usarlo (p. ej. un prelanzamiento cerrado), pero no lo exige.
    expect(parseServerEnv({ APP_ENV: "production" }).ACCESS_ENFORCED).toBe(false);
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
        OUTBOX_ENCRYPTION_KEY: KEY,
      }).CAPTURE_ENABLED,
    ).toBe(true);
  });

  it("los errores de configuración nunca incluyen el valor de la credencial", () => {
    try {
      parseServerEnv({ DATABASE_URL: "postgres://postgres:Sup3rSecreto@127.0.0.1/db" }); // secret-scan: sintético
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

  it("DEV-10: la captación exige la clave del outbox y ya se admite en staging (producción sigue sin correo fake)", () => {
    const base = { CAPTURE_ENABLED: "true", DATABASE_URL: DB, RATE_LIMIT_SECRET: SECRET };
    expect(() => parseServerEnv(base)).toThrow(/OUTBOX_ENCRYPTION_KEY/);
    for (const bad of ["corta", Buffer.alloc(16).toString("base64"), Buffer.alloc(33).toString("base64")]) {
      expect(() => parseServerEnv({ ...base, OUTBOX_ENCRYPTION_KEY: bad })).toThrow(/OUTBOX_ENCRYPTION_KEY/);
    }
    const ok = { ...base, OUTBOX_ENCRYPTION_KEY: KEY };
    expect(parseServerEnv({ ...ok, ...ACCESS, APP_ENV: "staging" }).CAPTURE_ENABLED).toBe(true);
    expect(() => parseServerEnv({ ...ok, APP_ENV: "production" })).toThrow(/Producción/);
    expect(
      parseServerEnv({ ...ok, APP_ENV: "production", EMAIL_MODE: "resend", RESEND_API_KEY: "re_x", EMAIL_FROM: "Academia <hola@academia.example>" })
        .CAPTURE_ENABLED,
    ).toBe(true);
  });

  it("DEV-10: valores por defecto de verificación, recuperación y tope de envíos", () => {
    expect(parseServerEnv({})).toMatchObject({
      VERIFICATION_TTL_MINUTES: 30,
      RESEND_COOLDOWN_SECONDS: 60,
      RESEND_LIMIT_PER_ORIGIN_10MIN: 10,
      RESEND_LIMIT_PER_EMAIL_HOUR: 5,
      RESEND_LIMIT_GLOBAL_DAY: 20,
      CONFIRM_LIMIT_PER_ORIGIN_10MIN: 30,
      EMAIL_SEND_LIMIT_DAY: 80,
      EMAIL_SEND_LIMIT_MONTH: 2500,
    });
  });

  it("DEV-10: la carpeta del correo fake solo en local/CI y con correo fake", () => {
    expect(parseServerEnv({ FAKE_EMAIL_DIR: "test-results/mail" }).FAKE_EMAIL_DIR).toBe("test-results/mail");
    expect(() => parseServerEnv({ ...ACCESS, APP_ENV: "staging", FAKE_EMAIL_DIR: "x" })).toThrow(/FAKE_EMAIL_DIR/);
    expect(() =>
      parseServerEnv({ FAKE_EMAIL_DIR: "x", EMAIL_MODE: "resend", RESEND_API_KEY: "re_x", EMAIL_FROM: "hola@academia.example" }),
    ).toThrow(/FAKE_EMAIL_DIR/);
  });

  it("DEV-10: el remitente no admite saltos de línea ni formatos raros", () => {
    const r = { EMAIL_MODE: "resend", RESEND_API_KEY: "re_x" };
    expect(parseServerEnv({ ...r, EMAIL_FROM: "hola@academia.example" }).EMAIL_FROM).toBe("hola@academia.example");
    for (const bad of ["hola", "A <hola@academia.example>\r\nBcc: x@y.z", "<hola@academia.example>"]) {
      expect(() => parseServerEnv({ ...r, EMAIL_FROM: bad })).toThrow(/EMAIL_FROM/);
    }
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

  it("DEV-15 A3: el certificado raíz de la base va en una ruta absoluta", () => {
    expect(parseServerEnv({}).DATABASE_CA_FILE).toBeUndefined();
    expect(parseServerEnv({ DATABASE_CA_FILE: "/etc/jonylif-academy/supabase-ca.crt" }).DATABASE_CA_FILE).toBe(
      "/etc/jonylif-academy/supabase-ca.crt",
    );
    expect(() => parseServerEnv({ DATABASE_CA_FILE: "supabase-ca.crt" })).toThrow(/DATABASE_CA_FILE/);
  });
});
