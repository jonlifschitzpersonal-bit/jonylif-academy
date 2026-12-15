import { z } from "zod";

/**
 * Configuración de servidor validada. Falla cerrado: todas las integraciones
 * están desactivadas por defecto y un modo real sin su configuración es un error.
 * Nunca exponer estos valores al cliente (sin prefijo NEXT_PUBLIC_).
 */

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z
  .object({
    APP_ENV: z.enum(["local", "ci", "staging", "production"]).default("local"),
    APP_ORIGIN: z.url().default("http://localhost:3000"),
    EMAIL_MODE: z.enum(["fake", "resend"]).default("fake"),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().optional(),
    STORAGE_MODE: z.enum(["disabled", "supabase"]).default("disabled"),
    /** Conexión del rol de aplicación (privilegios mínimos, DEV-08). La de migración es otra y no vive aquí. */
    DATABASE_URL: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    CAPTURE_ENABLED: flag,
    ROADMAP_DELIVERY_ENABLED: flag,
    ANALYTICS_ENABLED: flag,
    /** Indexación por buscadores: solo tras aprobar el lanzamiento y el dominio (DEV-07, gate Lanzamiento). */
    INDEXING_ENABLED: flag,
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_MODE === "resend" && (!env.RESEND_API_KEY || !env.EMAIL_FROM)) {
      ctx.addIssue({ code: "custom", message: "EMAIL_MODE=resend requiere RESEND_API_KEY y EMAIL_FROM" });
    }
    if (env.APP_ENV === "production" && env.EMAIL_MODE === "fake" && (env.CAPTURE_ENABLED || env.ROADMAP_DELIVERY_ENABLED)) {
      ctx.addIssue({ code: "custom", message: "Producción no admite correo fake con captación o entrega activas" });
    }
    if ((env.CAPTURE_ENABLED || env.ROADMAP_DELIVERY_ENABLED) && !env.DATABASE_URL) {
      ctx.addIssue({ code: "custom", message: "La captación y la entrega requieren DATABASE_URL" });
    }
    if (env.DATABASE_URL) {
      const db = databaseUrlProblem(env.DATABASE_URL);
      if (db) ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: db });
    }
    if (env.INDEXING_ENABLED) {
      const origin = new URL(env.APP_ORIGIN);
      if (env.APP_ENV !== "production" || origin.protocol !== "https:" || ["localhost", "127.0.0.1"].includes(origin.hostname)) {
        ctx.addIssue({
          code: "custom",
          message: "INDEXING_ENABLED requiere APP_ENV=production y un APP_ORIGIN https con el dominio aprobado",
        });
      }
    }
  });

/** Roles privilegiados que nunca atienden peticiones (P03 §4): dueño, superusuario o claves de servicio. */
const PRIVILEGED_DB_USERS = new Set(["postgres", "supabase_admin", "service_role", "supabase_auth_admin", "academy_app"]);

function databaseUrlProblem(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "no es una URL válida";
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return "debe ser una URL postgres://";
  const user = decodeURIComponent(url.username).split(".")[0] ?? "";
  if (!user) return "debe indicar el usuario del rol de aplicación";
  if (PRIVILEGED_DB_USERS.has(user)) return "no puede usar un rol privilegiado; usar un rol de login que herede de academy_app";
  return null;
}

export type ServerEnv = z.infer<typeof schema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Solo nombres de campo y mensajes; nunca valores.
    const detail = result.error.issues.map((i) => `${i.path.join(".") || "env"}: ${i.message}`).join("; ");
    throw new Error(`Configuración de servidor inválida: ${detail}`);
  }
  return result.data;
}
