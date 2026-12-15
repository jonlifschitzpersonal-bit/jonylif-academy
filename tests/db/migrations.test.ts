import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadMigrations, migrate } from "../../scripts/lib/migrate.ts";
import { connect, freshDatabase } from "./helpers";

const dir = fileURLToPath(new URL("../../db/migrations", import.meta.url));

// BE-01: migraciones reproducibles desde una base vacía y segunda pasada sin cambios.
describe("BE-01 · migraciones reproducibles", () => {
  let db: Awaited<ReturnType<typeof freshDatabase>>;
  beforeAll(async () => {
    db = await freshDatabase({ empty: true });
  });
  afterAll(async () => db.drop());

  it("aplica todas en una base vacía y la segunda pasada no hace nada", async () => {
    const total = loadMigrations(dir).length;
    expect(await migrate(db.superUrl, dir)).toEqual({ applied: loadMigrations(dir).map((m) => m.name), skipped: [] });
    const again = await migrate(db.superUrl, dir);
    expect(again.applied).toEqual([]);
    expect(again.skipped).toHaveLength(total);
  });

  it("la base reconstruida es idéntica a la plantilla (mismas tablas y columnas)", async () => {
    const shape = async (url: string) => {
      const c = await connect(url);
      const { rows } = await c.query(
        `select table_name, column_name, data_type, is_nullable from information_schema.columns
         where table_schema = 'academy' order by 1, 2`,
      );
      await c.end();
      return rows;
    };
    const template = await freshDatabase();
    try {
      expect(await shape(db.superUrl)).toEqual(await shape(template.superUrl));
    } finally {
      await template.drop();
    }
  });

  it("detecta una migración aplicada que cambió", async () => {
    const c = await connect(db.superUrl);
    await c.query(`update academy_migrations.applied set checksum = 'otro' where version = '0001'`);
    await c.end();
    await expect(migrate(db.superUrl, dir)).rejects.toThrow(/cambió después de aplicarse/);
  });

  it("una migración que falla no deja nada a medias", async () => {
    const empty = await freshDatabase({ empty: true });
    try {
      const { mkdtempSync, writeFileSync } = await import("node:fs");
      const { tmpdir } = await import("node:os");
      const { join } = await import("node:path");
      const bad = mkdtempSync(join(tmpdir(), "mig-fail-"));
      writeFileSync(join(bad, "0001_rota.sql"), "create schema academy_roto; create table academy_roto.t (id int); select 1/0;");
      await expect(migrate(empty.superUrl, bad)).rejects.toThrow(/Falló la migración 0001_rota.sql/);
      const c = await connect(empty.superUrl);
      const { rows } = await c.query(
        `select (select count(*) from pg_namespace where nspname = 'academy_roto')::int as schemas,
                (select count(*) from academy_migrations.applied)::int as applied`,
      );
      await c.end();
      expect(rows[0]).toEqual({ schemas: 0, applied: 0 });
    } finally {
      await empty.drop();
    }
  });
});
