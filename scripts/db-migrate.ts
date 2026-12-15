/**
 * npm run db:migrate — aplica las migraciones a MIGRATION_DATABASE_URL (solo base local, ver scripts/lib/migrate.ts).
 * La credencial de migración es distinta de la de la aplicación (DATABASE_URL) y nunca se imprime.
 */
import { fileURLToPath } from "node:url";
import { migrate } from "./lib/migrate.ts";

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("Falta MIGRATION_DATABASE_URL (base local). Para pruebas, `npm run test:db` levanta su propia base.");
  process.exit(2);
}
const dir = fileURLToPath(new URL("../db/migrations", import.meta.url));
try {
  const { applied, skipped } = await migrate(url, dir);
  console.log(`Migraciones aplicadas: ${applied.length} · ya presentes: ${skipped.length}`);
  for (const a of applied) console.log(`  + ${a}`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
