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

/** Entero positivo opcional desde el entorno (límites configurables). */
const limit = (fallback: number) =>
  z
    .string()
    .regex(/^[1-9][0-9]{0,6}$/, "debe ser un entero positivo")
    .optional()
    .transform((v) => (v === undefined || v === "" ? fallback : Number(v)));

/** Nombre de cabecera HTTP (solo la que fija el proxy de confianza; nunca una que pueda enviar el cliente sin filtrar). */
const HEADER_NAME_RE = /^[a-z0-9-]{1,64}$/;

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
    /**
     * Clave para las huellas HMAC de límites de frecuencia e idempotencia (DEV-09). Solo servidor; ≥ 32 caracteres.
     * Sin ella no se puede activar la captación.
     */
    RATE_LIMIT_SECRET: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    /**
     * Cabecera con la IP del cliente que escribe el proxy de confianza (p. ej. x-real-ip en el nginx de HestiaCP).
     * Vacía (local): no hay límite por origen, solo por correo y global. Se define en staging (DEV-15).
     */
    TRUSTED_IP_HEADER: z
      .string()
      .optional()
      .transform((v) => (v === "" || v === undefined ? undefined : v.toLowerCase())),
    /** Límites de altas (propuesta aprobada para DEV-09; se revisan en el gate Captación). */
    INTENT_LIMIT_PER_ORIGIN_10MIN: limit(10),
    INTENT_LIMIT_PER_EMAIL_HOUR: limit(5),
    INTENT_LIMIT_GLOBAL_DAY: limit(60),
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
    if (env.CAPTURE_ENABLED && (!env.RATE_LIMIT_SECRET || env.RATE_LIMIT_SECRET.length < 32)) {
      ctx.addIssue({ code: "custom", message: "La captación requiere RATE_LIMIT_SECRET de al menos 32 caracteres" });
    }
    // Sin verificación por correo (DEV-10) una alta no puede llegar a la persona: la captación solo se prueba en local/CI.
    if (env.CAPTURE_ENABLED && (env.APP_ENV === "staging" || env.APP_ENV === "production")) {
      ctx.addIssue({
        code: "custom",
        message: "CAPTURE_ENABLED no se admite en staging ni producción hasta implementar la verificación (DEV-10)",
      });
    }
    if (env.TRUSTED_IP_HEADER && !HEADER_NAME_RE.test(env.TRUSTED_IP_HEADER)) {
      ctx.addIssue({ code: "custom", path: ["TRUSTED_IP_HEADER"], message: "debe ser un nombre de cabecera" });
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
