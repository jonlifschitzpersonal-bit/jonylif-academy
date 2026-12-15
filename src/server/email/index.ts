import type { ServerEnv } from "../env.ts";
import { createFakeSender } from "./fake.ts";
import { createResendSender } from "./resend.ts";
import type { EmailSender } from "./types.ts";

/**
 * Adaptador según la configuración validada. Fake por defecto; Resend solo con EMAIL_MODE=resend, que la
 * configuración no admite sin credencial y remitente (y que requiere aprobación: gate Captación).
 */
export function senderFromEnv(env: ServerEnv): EmailSender {
  if (env.EMAIL_MODE === "resend") {
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new Error("EMAIL_MODE=resend sin configuración");
    return createResendSender({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
  }
  return createFakeSender({ sinkDir: env.FAKE_EMAIL_DIR });
}
