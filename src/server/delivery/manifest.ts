import approvals from "@/content/approvals.json";
import rawCatalog from "@/content/catalog.public.json";
import { verifyDeliveryManifest, type Delivery } from "@/domain/catalog/delivery";
import rawManifest from "./manifest.json";

/**
 * Manifiesto de entrega protegida (DEV-11, ADR-0013), verificado al importar contra la proyección pública y las
 * aprobaciones: si alguien lo edita a mano sin aprobación de descarga, el build falla. Solo servidor.
 */
export const deliveryManifest = verifyDeliveryManifest(rawManifest, rawCatalog, approvals);

/** Entrega aprobada de R00 en su versión publicada, o null (hoy: null, R00 sigue en borrador). */
export const ROADMAP_DELIVERY: Delivery | null = deliveryManifest.deliveries.find((d) => d.id === "R00") ?? null;
