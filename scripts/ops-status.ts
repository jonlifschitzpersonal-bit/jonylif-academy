/**
 * Estado operativo (DEV-13C, ADR-0015 §9): base, cola de correos, cuotas y volumen de analítica.
 *   REPORT_DATABASE_URL=... npm run ops:status
 * Rol de solo lectura (hereda de academy_reporting). Imprime JSON con contadores y alertas propuestas; sale con
 * código 1 si hay alguna alerta (útil para un timer en staging, DEV-15). No envía nada a servicios externos.
 */
import { createDb } from "../src/server/db/client.ts";
import { parseServerEnv } from "../src/server/env.ts";
import { readOpsStatus } from "../src/server/ops/status.ts";

const url = process.env.REPORT_DATABASE_URL;
if (!url) {
  console.error("Falta REPORT_DATABASE_URL (rol que hereda de academy_reporting).");
  process.exit(2);
}
let env;
try {
  // Solo para leer los límites. DATABASE_URL queda (la validación la exige con la captación prendida, DEV-16) pero
  // no se usa: la conexión es la del rol de reporte.
  env = parseServerEnv(process.env);
} catch (e) {
  console.error((e as Error).message);
  process.exit(2);
}
const db = createDb(url, { max: 1 });
let status;
try {
  const c = await db.connect();
  try {
    status = await readOpsStatus(c, {
      sendLimitDay: env.EMAIL_SEND_LIMIT_DAY,
      sendLimitMonth: env.EMAIL_SEND_LIMIT_MONTH,
      analyticsDay: env.ANALYTICS_LIMIT_GLOBAL_DAY,
    });
  } finally {
    c.release();
  }
} catch {
  status = { database: "down", outbox: null, analytics: null, alerts: ["La base no responde."] };
} finally {
  await db.end().catch(() => undefined);
}
console.log(JSON.stringify(status, null, 2));
if (status.alerts.length > 0) process.exitCode = 1;
