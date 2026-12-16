import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  assertLocalDatabase,
  assertProductionDatabase,
  assertStagingDatabase,
  loadMigrations,
  supabaseProjectRef,
} from "../../scripts/lib/migrate.ts";

const dir = fileURLToPath(new URL("../../db/migrations", import.meta.url));

describe("migrador", () => {
  it("solo acepta bases locales y no filtra credenciales en el error", () => {
    expect(() => assertLocalDatabase("postgres://u:p@127.0.0.1:5432/db")).not.toThrow();
    expect(() => assertLocalDatabase("postgres://u:p@localhost/db")).not.toThrow();
    for (const url of [
      "postgres://u:secreto@db.abcdefgh.supabase.co:5432/postgres", // secret-scan: sintético
      "postgres://u:secreto@aws-0-sa-east-1.pooler.supabase.com:6543/postgres", // secret-scan: sintético
      "postgres://u:secreto@10.0.0.5/db", // secret-scan: sintético
    ]) {
      expect(() => assertLocalDatabase(url)).toThrow(/no es local/);
      try {
        assertLocalDatabase(url);
      } catch (e) {
        expect((e as Error).message).not.toContain("secreto");
      }
    }
    expect(() => assertLocalDatabase("no es una url")).toThrow("URL de base de datos inválida");
  });

  it("staging solo con un host de Supabase y el certificado raíz en ruta absoluta; sin filtrar credenciales", () => {
    const ca = join(tmpdir(), "supabase-ca.crt");
    const pooler = "postgres://u:secreto@aws-0-us-west-2.pooler.supabase.com:5432/postgres"; // secret-scan: sintético
    expect(() => assertStagingDatabase(pooler, ca)).not.toThrow();
    expect(() => assertStagingDatabase("postgres://u:secreto@db.abcdefgh.supabase.co:5432/postgres", ca)).not.toThrow(); // secret-scan: sintético
    for (const [url, file, re] of [
      ["postgres://u:secreto@127.0.0.1/db", ca, /no es de Supabase/], // secret-scan: sintético
      ["postgres://u:secreto@10.0.0.5/db", ca, /no es de Supabase/], // secret-scan: sintético
      ["postgres://u:secreto@supabase.com.evil.example/db", ca, /no es de Supabase/], // secret-scan: sintético
      [pooler, undefined, /certificado raíz/],
      [pooler, "supabase-ca.crt", /certificado raíz/],
    ] as const) {
      expect(() => assertStagingDatabase(url, file)).toThrow(re);
      try {
        assertStagingDatabase(url, file);
      } catch (e) {
        expect((e as Error).message).not.toContain("secreto");
      }
    }
  });

  it("producción exige además la referencia del proyecto escrita a mano, sin filtrar credenciales", () => {
    const ca = join(tmpdir(), "supabase-ca.crt");
    const ref = "abcdefghijklmnopqrst";
    const pooler = `postgres://postgres.${ref}:secreto@aws-1-sa-east-1.pooler.supabase.com:5432/postgres`; // secret-scan: sintético
    const direct = `postgres://postgres:secreto@db.${ref}.supabase.co:5432/postgres`; // secret-scan: sintético
    expect(supabaseProjectRef(pooler)).toBe(ref);
    expect(supabaseProjectRef(direct)).toBe(ref);
    expect(() => assertProductionDatabase(pooler, ca, ref)).not.toThrow();
    expect(() => assertProductionDatabase(direct, ca, ref)).not.toThrow();
    for (const [url, file, confirm, re] of [
      [pooler, ca, undefined, /MIGRATION_CONFIRM_REF/],
      [pooler, ca, "", /MIGRATION_CONFIRM_REF/],
      [pooler, ca, "zzzzzzzzzzzzzzzzzzzz", /MIGRATION_CONFIRM_REF/],
      [pooler, undefined, ref, /certificado raíz/],
      ["postgres://postgres:secreto@aws-1-sa-east-1.pooler.supabase.com:5432/postgres", ca, ref, /de qué proyecto/], // secret-scan: sintético
      [`postgres://postgres.${ref}:secreto@10.0.0.5/db`, ca, ref, /no es de Supabase/], // secret-scan: sintético
    ] as const) {
      expect(() => assertProductionDatabase(url, file, confirm)).toThrow(re);
      try {
        assertProductionDatabase(url, file, confirm);
      } catch (e) {
        expect((e as Error).message).not.toContain("secreto");
        expect((e as Error).message).toContain("producción");
      }
    }
  });

  it("las migraciones del repo tienen nombre válido, versión única y orden estable", () => {
    const migrations = loadMigrations(dir);
    expect(migrations.length).toBeGreaterThan(0);
    expect(migrations.map((m) => m.version)).toEqual([...migrations.map((m) => m.version)].sort());
    expect(migrations[0]!.name).toBe("0001_captacion_inicial.sql");
  });

  it("el checksum no depende de los finales de línea", () => {
    const a = mkdtempSync(join(tmpdir(), "mig-a-"));
    const b = mkdtempSync(join(tmpdir(), "mig-b-"));
    writeFileSync(join(a, "0001_x.sql"), "select 1;\nselect 2;\n");
    writeFileSync(join(b, "0001_x.sql"), "select 1;\r\nselect 2;\r\n");
    expect(loadMigrations(a)[0]!.checksum).toBe(loadMigrations(b)[0]!.checksum);
  });

  it("rechaza nombres inválidos y versiones repetidas", () => {
    const bad = mkdtempSync(join(tmpdir(), "mig-bad-"));
    writeFileSync(join(bad, "1_x.sql"), "select 1;");
    expect(() => loadMigrations(bad)).toThrow(/Nombre de migración inválido/);
    const dup = mkdtempSync(join(tmpdir(), "mig-dup-"));
    writeFileSync(join(dup, "0001_a.sql"), "select 1;");
    writeFileSync(join(dup, "0001_b.sql"), "select 1;");
    expect(() => loadMigrations(dup)).toThrow(/repetida/);
  });
});
