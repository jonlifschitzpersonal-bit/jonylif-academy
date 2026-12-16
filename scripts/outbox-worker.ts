/**
 * Procesa los correos pendientes del outbox una vez y termina (DEV-10). Ejecución manual en esta etapa:
 *   npm run outbox:work
 * En staging lo ejecutará un timer dedicado bajo el usuario de la aplicación (DEV-15, con aprobación).
 * Lee la misma configuración de servidor que la app; sin captación activa no hace nada.
 * Solo imprime contadores: nunca direcciones, tokens ni enlaces.
 */
import { createDb } from "../src/server/db/client.ts";
import { senderFromEnv } from "../src/server/email/index.ts";
import { parseServerEnv } from "../src/server/env.ts";
import { parseOutboxKey } from "../src/server/outbox/crypto.ts";
import { processOutbox } from "../src/server/outbox/worker.ts";

let env;
try {
  env = parseServerEnv(process.env);
} catch (e) {
  console.error((e as Error).message);
  process.exit(2);
}
if (!env.CAPTURE_ENABLED || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET || !env.OUTBOX_ENCRYPTION_KEY) {
  console.error("La captación está apagada o incompleta: no hay nada que enviar.");
  process.exit(2);
}

if (env.MAINTENANCE_MODE) {
  // Con el sitio cerrado no sale nada: los enlaces llevarían a una página en mantenimiento (DEV-16, ADR-0021).
  console.error("Modo mantenimiento: no se envían correos.");
  process.exit(2);
}

const db = createDb(env.DATABASE_URL, { max: 2 });
const total = { claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0, deferred: 0 };
try {
  // Lotes hasta vaciar lo vencido, con un máximo por ejecución.
  for (let i = 0; i < 10; i++) {
    const s = await processOutbox(db, {
      sender: senderFromEnv(env),
      outboxKey: parseOutboxKey(env.OUTBOX_ENCRYPTION_KEY),
      secret: env.RATE_LIMIT_SECRET,
      origin: env.APP_ORIGIN,
      ttlMinutes: env.VERIFICATION_TTL_MINUTES,
      sendLimitDay: env.EMAIL_SEND_LIMIT_DAY,
      sendLimitMonth: env.EMAIL_SEND_LIMIT_MONTH,
      marketingEnabled: env.MARKETING_ENABLED,
    });
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += s[k];
    if (s.claimed === 0) break;
  }
  console.log(JSON.stringify({ event: "outbox.run", ...total }));
} catch (e) {
  const code = (e as { code?: unknown }).code;
  console.error(JSON.stringify({ event: "outbox.error", code: typeof code === "string" ? code : "unknown" }));
  process.exitCode = 1;
} finally {
  await db.end();
}
