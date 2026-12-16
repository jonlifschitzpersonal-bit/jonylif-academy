/**
 * npm run db:migrate — aplica las migraciones a MIGRATION_DATABASE_URL (ver scripts/lib/migrate.ts).
 * Por defecto solo base local. Staging se pide con MIGRATION_TARGET=staging y MIGRATION_CA_FILE (certificado raíz
 * de Supabase); TLS siempre verificado. Producción, con MIGRATION_TARGET=production, el certificado y además
 * MIGRATION_CONFIRM_REF con la referencia del proyecto (DEV-16 etapa 3). La credencial de migración es distinta de la de la aplicación
 * (DATABASE_URL) y nunca se imprime.
 */
import { fileURLToPath } from "node:url";
import { migrate } from "./lib/migrate.ts";

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error("Falta MIGRATION_DATABASE_URL (base local). Para pruebas, `npm run test:db` levanta su propia base.");
  process.exit(2);
}
const target = process.env.MIGRATION_TARGET ?? "local";
if (target !== "local" && target !== "staging" && target !== "production") {
  console.error(`MIGRATION_TARGET inválido: ${target} (local, staging o production)`);
  process.exit(2);
}
const dir = fileURLToPath(new URL("../db/migrations", import.meta.url));
try {
  const { applied, skipped } = await migrate(url, dir, {
    target,
    caFile: process.env.MIGRATION_CA_FILE,
    confirmRef: process.env.MIGRATION_CONFIRM_REF,
  });
  console.log(`Migraciones aplicadas: ${applied.length} · ya presentes: ${skipped.length}`);
  for (const a of applied) console.log(`  + ${a}`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
