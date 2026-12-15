import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/domain/contacts/email";

describe("normalizeEmail", () => {
  it("recorta, baja el dominio y deduplica sin mayúsculas en la parte local", () => {
    expect(normalizeEmail("  Alumno.Uno@Example.TEST ")).toEqual({
      ok: true,
      email: "Alumno.Uno@example.test",
      key: "alumno.uno@example.test",
    });
  });

  it("no asume equivalencias: puntos y +etiqueta son direcciones distintas", () => {
    const a = normalizeEmail("alumno@example.test");
    const b = normalizeEmail("a.lumno@example.test");
    const c = normalizeEmail("alumno+r00@example.test");
    expect(new Set([a, b, c].map((r) => (r.ok ? r.key : null))).size).toBe(3);
  });

  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["sin-arroba.example.test", "format"],
    ["dos@@example.test", "format"],
    ["a@b@example.test", "format"],
    ["espacio interno@example.test", "format"],
    ["tab\t@example.test", "format"],
    [".punto@example.test", "format"],
    ["doble..punto@example.test", "format"],
    ["alumno@example", "format"],
    ["alumno@-example.test", "format"],
    ["alumno@example.t", "format"],
    ['"citado"@example.test', "unsupported"],
    ["alumno@[127.0.0.1]", "unsupported"],
    ["alumnö@example.test", "unsupported"],
    ["alumno@ejemplo.españa", "unsupported"], // secret-scan: sintético
    [`${"a".repeat(65)}@example.test`, "format"],
    [`a@${"b".repeat(250)}.test`, "too_long"],
  ])("rechaza %j (%s)", (input, reason) => {
    expect(normalizeEmail(input)).toEqual({ ok: false, reason });
  });
});
