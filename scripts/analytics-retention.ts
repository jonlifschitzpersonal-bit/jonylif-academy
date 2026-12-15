/**
 * Retención de la analítica (DEV-13C, ADR-0015 §8). PROPUESTA: no se programa hasta aprobar el gate Legal.
 *   RETENTION_DATABASE_URL=... npm run analytics:retention
 * Conexión con un rol de login que herede de academy_retention. Mueve los eventos de más de 30 días a totales
 * diarios sin identificadores y borra los totales de más de 12 meses. Solo imprime contadores.
 */
import { createDb } from "../src/server/db/client.ts";
import { applyRetention } from "../src/server/analytics/retention.ts";

const url = process.env.RETENTION_DATABASE_URL;
if (!url) {
  console.error("Falta RETENTION_DATABASE_URL (rol que hereda de academy_retention).");
  process.exit(2);
}
const db = createDb(url, { max: 1 });
try {
  console.log(JSON.stringify({ event: "analytics.retention", ...(await applyRetention(db)) }));
} catch (e) {
  const code = (e as { code?: unknown }).code;
  console.error(JSON.stringify({ event: "analytics.retention_error", code: typeof code === "string" ? code : "unknown" }));
  process.exitCode = 1;
} finally {
  await db.end();
}
