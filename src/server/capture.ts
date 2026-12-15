import type { Delivery } from "@/domain/catalog/delivery";
import type { RequestablePurpose } from "@/domain/intents/contract";
import type { LinkPurpose } from "@/domain/verification/link";
import { ROADMAP_DELIVERY } from "./delivery/manifest";
import { parseServerEnv, type ServerEnv } from "./env";

/**
 * ¿Se entrega la guía? (DEV-11). Exige, en cada petición: ROADMAP_DELIVERY_ENABLED, almacenamiento privado
 * configurado, base de datos y una entrega aprobada en el manifiesto (que implica R00 publicado en esa versión
 * con aprobación de descarga). No depende de CAPTURE_ENABLED: cerrar las altas no corta a quien ya confirmó.
 */
export function deliveryOpenFor(env: ServerEnv, delivery: Delivery | null = ROADMAP_DELIVERY): delivery is Delivery {
  return (
    delivery !== null &&
    env.ROADMAP_DELIVERY_ENABLED &&
    env.STORAGE_MODE === "filesystem" &&
    env.DELIVERY_FILES_DIR !== undefined &&
    env.DATABASE_URL !== undefined
  );
}

/**
 * ¿Se aceptan solicitudes de este propósito? Se evalúa en cada petición (página y API), con la configuración
 * de servidor: un flag de interfaz no protege nada.
 * - Curso: CAPTURE_ENABLED.
 * - Roadmap: además la entrega abierta (no se pide una guía que no se puede entregar; product-scope).
 */
export function captureOpenFor(env: ServerEnv, purpose: RequestablePurpose, roadmapDelivery: Delivery | null = ROADMAP_DELIVERY): boolean {
  if (!env.CAPTURE_ENABLED) return false;
  if (purpose === "roadmap_delivery") return deliveryOpenFor(env, roadmapDelivery);
  return true;
}

/**
 * ¿Se aceptan pedidos de novedades y se confirman? (DEV-12). Exige captación y MARKETING_ENABLED. Apagado, la
 * casilla no aparece y una casilla marcada que llegue igual (página vieja o pedido armado) no se registra.
 */
export function marketingOpenFor(env: ServerEnv): boolean {
  return env.CAPTURE_ENABLED && env.MARKETING_ENABLED;
}

/** ¿Se puede confirmar un enlace de este propósito? Curso y roadmap como el alta; novedades con su propio flag. */
export function linkOpenFor(env: ServerEnv, purpose: LinkPurpose, roadmapDelivery: Delivery | null = ROADMAP_DELIVERY): boolean {
  return purpose === "marketing" ? marketingOpenFor(env) : captureOpenFor(env, purpose, roadmapDelivery);
}

/**
 * ¿Funciona la baja? (DEV-12). Solo necesita la base y la clave de huellas: no depende de la captación ni de
 * MARKETING_ENABLED, porque quien recibió un enlace de baja tiene que poder usarlo aunque se apaguen las altas.
 */
export function preferencesOpenFor(env: ServerEnv): env is ServerEnv & { DATABASE_URL: string; RATE_LIMIT_SECRET: string } {
  return env.DATABASE_URL !== undefined && env.RATE_LIMIT_SECRET !== undefined;
}

/** Versión para páginas: si la configuración es inválida, falla cerrado (sin formulario). */
export function captureOpen(purpose: RequestablePurpose): boolean {
  try {
    return captureOpenFor(parseServerEnv(process.env), purpose);
  } catch {
    return false;
  }
}

/** Versiones para páginas de confirmación, novedades y baja: configuración inválida = cerrada. */
export function linkOpen(purpose: LinkPurpose): boolean {
  try {
    return linkOpenFor(parseServerEnv(process.env), purpose);
  } catch {
    return false;
  }
}

export function marketingOpen(): boolean {
  try {
    return marketingOpenFor(parseServerEnv(process.env));
  } catch {
    return false;
  }
}

export function preferencesOpen(): boolean {
  try {
    return preferencesOpenFor(parseServerEnv(process.env));
  } catch {
    return false;
  }
}

/** Versión para páginas de la entrega: configuración inválida = cerrada. */
export function deliveryOpen(): boolean {
  try {
    return deliveryOpenFor(parseServerEnv(process.env));
  } catch {
    return false;
  }
}
