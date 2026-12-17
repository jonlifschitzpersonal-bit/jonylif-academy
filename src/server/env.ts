import { isAbsolute } from "node:path";
import { z } from "../domain/zod.ts";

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
    /**
     * Archivos de entrega protegida (DEV-11, ADR-0013): `filesystem` lee de DELIVERY_FILES_DIR, una carpeta privada
     * del servidor fuera de public/ y del build. `disabled`: no se entrega nada.
     */
    STORAGE_MODE: z.enum(["disabled", "filesystem"]).default("disabled"),
    /** Carpeta absoluta con <id>/<versión>/<archivo> de los recursos aprobados. Nunca dentro de la app. */
    DELIVERY_FILES_DIR: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    /** Sesión de descarga tras confirmar (D-S05-06: 15 min). */
    ACCESS_SESSION_TTL_MINUTES: limit(15),
    /** Conexión del rol de aplicación (privilegios mínimos, DEV-08). La de migración es otra y no vive aquí. */
    DATABASE_URL: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    /** Certificado raíz del proveedor de la base (p. ej. Supabase). Ruta absoluta; lo lee el cliente (db/client.ts). */
    DATABASE_CA_FILE: z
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
    /**
     * Clave AES-256-GCM (32 bytes en base64) para el token que espera en el outbox hasta salir por correo (DEV-10).
     * Separada de la base: quien lea la tabla no puede usar los enlaces. Obligatoria con captación.
     */
    OUTBOX_ENCRYPTION_KEY: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    /** Verificación y recuperación (DEV-10; propuesta aprobada, se revisa en el gate Captación). */
    VERIFICATION_TTL_MINUTES: limit(30),
    RESEND_COOLDOWN_SECONDS: limit(60),
    RESEND_LIMIT_PER_ORIGIN_10MIN: limit(10),
    RESEND_LIMIT_PER_EMAIL_HOUR: limit(5),
    RESEND_LIMIT_GLOBAL_DAY: limit(20),
    CONFIRM_LIMIT_PER_ORIGIN_10MIN: limit(30),
    /** Tope propio de envíos, por debajo de la cuota del proveedor (días y meses UTC). */
    EMAIL_SEND_LIMIT_DAY: limit(80),
    EMAIL_SEND_LIMIT_MONTH: limit(2500),
    /**
     * Solo local/CI con correo fake: carpeta donde el adaptador fake deja los mensajes para inspeccionarlos
     * (datos sintéticos). Vacía: el fake descarta los mensajes.
     */
    FAKE_EMAIL_DIR: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    ROADMAP_DELIVERY_ENABLED: flag,
    /**
     * Descarga directa de kits libres (DEV-17, ADR-0022) desde DELIVERY_FILES_DIR. Apagada, las fichas no ofrecen
     * descarga y /descargas responde 404. Prendida, solo se sirven los archivos aprobados por versión y checksum.
     */
    DOWNLOADS_ENABLED: flag,
    /**
     * Novedades (DEV-12, ADR-0014). Apagado: la casilla no aparece, no se registran pedidos y no salen correos de
     * confirmación. La baja funciona siempre que haya base de datos: no depende de este flag ni de la captación.
     */
    MARKETING_ENABLED: flag,
    /** Vigencia de cada enlace de baja (ADR-0014 §5: un año). Reutilizable mientras esté vigente. */
    UNSUBSCRIBE_TTL_DAYS: limit(365),
    PREFERENCES_LIMIT_PER_ORIGIN_10MIN: limit(30),
    /**
     * Analítica propia mínima (DEV-13, ADR-0015). Apagada por defecto. Encendida registra eventos sin datos de la
     * persona en la base; en producción además exige el aviso de privacidad aprobado (gate Legal). Los eventos del
     * navegador se fijan en el build (next.config.ts): cambiar este valor requiere volver a construir.
     */
    ANALYTICS_ENABLED: flag,
    /** Topes de eventos del navegador: por origen (proxy de confianza) y global diario (cuota de la base). */
    ANALYTICS_LIMIT_PER_ORIGIN_10MIN: limit(120),
    ANALYTICS_LIMIT_GLOBAL_DAY: limit(5000),
    /** Indexación por buscadores: solo tras aprobar el lanzamiento y el dominio (DEV-07, gate Lanzamiento). */
    INDEXING_ENABLED: flag,
    /**
     * Modo mantenimiento (DEV-16, ADR-0021): todo el sitio responde 503 con una página neutra y el procesador de
     * correos no envía. Lo lee el proxy al arrancar: cambiarlo requiere reiniciar el servicio.
     */
    MAINTENANCE_MODE: flag,
    /**
     * Cloudflare Access en el origen (DEV-15, ADR-0018): cada petición necesita un JWT de Access válido. Obligatorio
     * en staging. ACCESS_TEAM_DOMAIN es `https://<equipo>.cloudflareaccess.com` y ACCESS_AUD la etiqueta de la app.
     */
    ACCESS_ENFORCED: flag,
    ACCESS_TEAM_DOMAIN: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
    ACCESS_AUD: z
      .string()
      .optional()
      .transform((v) => (v === "" ? undefined : v)),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_MODE === "resend" && (!env.RESEND_API_KEY || !env.EMAIL_FROM)) {
      ctx.addIssue({ code: "custom", message: "EMAIL_MODE=resend requiere RESEND_API_KEY y EMAIL_FROM" });
    }
    if (env.APP_ENV === "production" && env.EMAIL_MODE === "fake" && (env.CAPTURE_ENABLED || env.ROADMAP_DELIVERY_ENABLED)) {
      ctx.addIssue({ code: "custom", message: "Producción no admite correo fake con captación o entrega activas" });
    }
    if (env.STORAGE_MODE === "filesystem" && !(env.DELIVERY_FILES_DIR && isAbsolute(env.DELIVERY_FILES_DIR))) {
      ctx.addIssue({ code: "custom", path: ["DELIVERY_FILES_DIR"], message: "STORAGE_MODE=filesystem requiere una ruta absoluta" });
    }
    if (env.ROADMAP_DELIVERY_ENABLED && env.STORAGE_MODE !== "filesystem") {
      ctx.addIssue({ code: "custom", message: "ROADMAP_DELIVERY_ENABLED requiere STORAGE_MODE=filesystem" });
    }
    if (env.DOWNLOADS_ENABLED && env.STORAGE_MODE !== "filesystem") {
      ctx.addIssue({ code: "custom", message: "DOWNLOADS_ENABLED requiere STORAGE_MODE=filesystem" });
    }
    if (env.UNSUBSCRIBE_TTL_DAYS > 730) {
      ctx.addIssue({ code: "custom", path: ["UNSUBSCRIBE_TTL_DAYS"], message: "máximo 730 días" });
    }
    if (env.ACCESS_SESSION_TTL_MINUTES > 60) {
      ctx.addIssue({ code: "custom", path: ["ACCESS_SESSION_TTL_MINUTES"], message: "la sesión de descarga es breve: máximo 60 minutos" });
    }
    if ((env.CAPTURE_ENABLED || env.ROADMAP_DELIVERY_ENABLED) && !env.DATABASE_URL) {
      ctx.addIssue({ code: "custom", message: "La captación y la entrega requieren DATABASE_URL" });
    }
    if (env.CAPTURE_ENABLED && (!env.RATE_LIMIT_SECRET || env.RATE_LIMIT_SECRET.length < 32)) {
      ctx.addIssue({ code: "custom", message: "La captación requiere RATE_LIMIT_SECRET de al menos 32 caracteres" });
    }
    if (env.CAPTURE_ENABLED && !env.OUTBOX_ENCRYPTION_KEY) {
      ctx.addIssue({ code: "custom", message: "La captación requiere OUTBOX_ENCRYPTION_KEY" });
    }
    if (env.ANALYTICS_ENABLED && (!env.DATABASE_URL || !env.RATE_LIMIT_SECRET || env.RATE_LIMIT_SECRET.length < 32)) {
      ctx.addIssue({ code: "custom", message: "ANALYTICS_ENABLED requiere DATABASE_URL y RATE_LIMIT_SECRET de al menos 32 caracteres" });
    }
    if (env.OUTBOX_ENCRYPTION_KEY && !isKey32(env.OUTBOX_ENCRYPTION_KEY)) {
      ctx.addIssue({ code: "custom", path: ["OUTBOX_ENCRYPTION_KEY"], message: "debe ser una clave de 32 bytes en base64" });
    }
    if (env.FAKE_EMAIL_DIR && (env.EMAIL_MODE !== "fake" || !["local", "ci"].includes(env.APP_ENV))) {
      ctx.addIssue({ code: "custom", path: ["FAKE_EMAIL_DIR"], message: "solo se admite con EMAIL_MODE=fake en local o CI" });
    }
    if (env.EMAIL_FROM !== undefined && env.EMAIL_FROM !== "" && !EMAIL_FROM_RE.test(env.EMAIL_FROM)) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "debe ser «Nombre <direccion@dominio>» o una dirección" });
    }
    if (env.TRUSTED_IP_HEADER && !HEADER_NAME_RE.test(env.TRUSTED_IP_HEADER)) {
      ctx.addIssue({ code: "custom", path: ["TRUSTED_IP_HEADER"], message: "debe ser un nombre de cabecera" });
    }
    if (env.DATABASE_CA_FILE && !isAbsolute(env.DATABASE_CA_FILE)) {
      ctx.addIssue({ code: "custom", path: ["DATABASE_CA_FILE"], message: "debe ser una ruta absoluta" });
    }
    if (env.DATABASE_URL) {
      const db = databaseUrlProblem(env.DATABASE_URL);
      if (db) ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: db });
    }
    if (env.APP_ENV === "staging" && !env.ACCESS_ENFORCED) {
      ctx.addIssue({ code: "custom", path: ["ACCESS_ENFORCED"], message: "staging exige Cloudflare Access en el origen" });
    }
    if (env.ACCESS_ENFORCED && (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD)) {
      ctx.addIssue({ code: "custom", message: "ACCESS_ENFORCED requiere ACCESS_TEAM_DOMAIN y ACCESS_AUD" });
    }
    if (env.ACCESS_TEAM_DOMAIN && !ACCESS_TEAM_RE.test(env.ACCESS_TEAM_DOMAIN)) {
      ctx.addIssue({ code: "custom", path: ["ACCESS_TEAM_DOMAIN"], message: "debe ser https://<equipo>.cloudflareaccess.com" });
    }
    if (env.ACCESS_AUD && !/^[a-f0-9]{64}$/.test(env.ACCESS_AUD)) {
      ctx.addIssue({ code: "custom", path: ["ACCESS_AUD"], message: "debe ser la etiqueta de audiencia de la app (64 hex)" });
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

/** Equipo de Cloudflare Access: solo el dominio del equipo, sin ruta ni barra final. */
const ACCESS_TEAM_RE = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/;

/** Remitente: dirección simple o «Nombre <dirección>», sin saltos de línea (evita inyección de cabeceras). */
const EMAIL_FROM_RE = /^(?:[^<>\r\n"]{1,64} <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)$/;

function isKey32(value: string): boolean {
  return /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value, "base64").length === 32;
}

/** Roles privilegiados que nunca atienden peticiones (P03 §4): dueño, superusuario o claves de servicio. */
const PRIVILEGED_DB_USERS = new Set([
  "postgres",
  "supabase_admin",
  "service_role",
  "supabase_auth_admin",
  "academy_app",
  // Roles de reporte y retención (DEV-13): nunca atienden peticiones web.
  "academy_reporting",
  "academy_retention",
]);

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
