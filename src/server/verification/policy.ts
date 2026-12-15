import type { ServerEnv } from "../env.ts";
import { parseOutboxKey } from "../outbox/crypto.ts";
import type { LinkPolicy } from "./issue.ts";

/** Política de enlaces desde la configuración validada. Lanza si falta la clave del outbox (falla cerrado). */
export function linkPolicy(env: ServerEnv): LinkPolicy {
  if (!env.OUTBOX_ENCRYPTION_KEY) throw new Error("OUTBOX_ENCRYPTION_KEY ausente");
  return {
    ttlMinutes: env.VERIFICATION_TTL_MINUTES,
    cooldownSeconds: env.RESEND_COOLDOWN_SECONDS,
    outboxKey: parseOutboxKey(env.OUTBOX_ENCRYPTION_KEY),
    unsubscribeDays: env.UNSUBSCRIBE_TTL_DAYS,
  };
}
