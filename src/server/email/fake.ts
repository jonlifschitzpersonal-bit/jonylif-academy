import { createHash } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { EmailMessage, EmailSender, SendResult } from "./types.ts";

/**
 * Adaptador fake (DEV-10): no hay red ni correo real. Simula aceptación, fallos, timeout y cuota.
 * - `scenarios`: resultados en orden para las pruebas; al agotarse, acepta.
 * - `sinkDir`: solo local/CI (lo valida la configuración). Deja cada mensaje en un JSON para que el arnés lo
 *   inspeccione. Sin carpeta, el mensaje se descarta. Nunca se usa con direcciones reales.
 */
export type FakeScenario = SendResult["kind"] | "timeout";

export function createFakeSender(opts: { scenarios?: FakeScenario[]; sinkDir?: string | undefined } = {}): EmailSender & {
  sent: EmailMessage[];
} {
  const queue = [...(opts.scenarios ?? [])];
  const sent: EmailMessage[] = [];
  const sender = async (message: EmailMessage): Promise<SendResult> => {
    const next = queue.shift() ?? "accepted";
    switch (next) {
      case "timeout":
        return { kind: "retry", reason: "timeout" };
      case "retry":
        return { kind: "retry", reason: "fake_unavailable", retryAfterSeconds: 1 };
      case "quota":
        return { kind: "quota", reason: "fake_quota" };
      case "permanent":
        return { kind: "permanent", reason: "fake_rejected" };
      case "accepted": {
        sent.push(message);
        const id = createHash("sha256").update(message.idempotencyKey).digest("hex").slice(0, 24);
        if (opts.sinkDir) {
          mkdirSync(opts.sinkDir, { recursive: true });
          // Escritura atómica (temporal + rename): quien lea la carpeta en paralelo nunca ve un JSON a medias.
          const name = join(opts.sinkDir, `${Date.now()}-${id}.json`);
          writeFileSync(`${name}.tmp`, JSON.stringify(message));
          renameSync(`${name}.tmp`, name);
        }
        return { kind: "accepted", providerId: `fake-${id}` };
      }
    }
  };
  return Object.assign(sender, { sent });
}
