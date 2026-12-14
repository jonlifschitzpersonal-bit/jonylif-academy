import { verifyPublicCatalog } from "@/domain/catalog/verify";
import approvals from "./approvals.json";
import rawCatalog from "./catalog.public.json";

/**
 * ÚNICA fuente de recursos para el sitio. Se verifica al importar: si el archivo
 * no cumple el contrato o no tiene aprobaciones, el build falla (fail closed).
 * Nunca importar el catálogo interno ni rutas del paquete de referencias.
 */
export const publicCatalog = verifyPublicCatalog(rawCatalog, approvals);
