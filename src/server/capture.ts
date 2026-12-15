import type { Delivery } from "@/domain/catalog/delivery";
import type { RequestablePurpose } from "@/domain/intents/contract";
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

/** Versión para páginas: si la configuración es inválida, falla cerrado (sin formulario). */
export function captureOpen(purpose: RequestablePurpose): boolean {
  try {
    return captureOpenFor(parseServerEnv(process.env), purpose);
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
