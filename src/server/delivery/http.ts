import { analyticsContext, recordStandalone } from "@/server/analytics/record";
import { DELIVERY_PATHS } from "@/content/delivery";
import type { Delivery, DeliveryFormat } from "@/domain/catalog/delivery";
import { deliveryOpenFor } from "@/server/capture";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";
import { sqlStateOf } from "@/server/http/common";
import { checkDeliverySession } from "./access";
import { sessionTokenFrom } from "./cookie";
import { guideCsp } from "./guide-csp";
import { DeliveryFileError, readVerified, storageFromDir, type DeliveryStorage } from "./storage";

/**
 * GET /recursos/roadmap/guia y /recursos/roadmap/descarga (DEV-11, ADR-0013, S05_P03 §7, BE-13/14).
 * En cada pedido se revalidan, en este orden: gate de entrega (cerrado → 404 real), sesión (cookie), derecho,
 * versión aprobada y, por último, tamaño y SHA-256 del archivo. Solo entonces se envían los bytes.
 * - Sin acceso vigente o con un fallo, nunca se muestra un archivo ni un detalle: 303 a /recursos/roadmap/gracias,
 *   que explica el estado real (y ofrece pedir otro enlace o reintentar).
 * - Respuestas privadas: no-store, noindex, sin Referer. La credencial no se registra.
 */
export type DeliveryDeps = {
  env: () => ServerEnv;
  db: (url: string) => Db;
  delivery: Delivery | null;
  storage?: (dir: string) => DeliveryStorage;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

const PRIVATE_HEADERS = {
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
} as const;

function notFound(): Response {
  return new Response("No encontrado", { status: 404, headers: { ...PRIVATE_HEADERS, "content-type": "text/plain; charset=utf-8" } });
}

function seeResult(origin: string, path: string): Response {
  return new Response(null, { status: 303, headers: { ...PRIVATE_HEADERS, location: new URL(path, origin).toString() } });
}

/** filename ASCII de respaldo + filename* UTF-8 (RFC 6266); el nombre sale del manifiesto validado. */
function attachment(file: string): string {
  return `attachment; filename="${file.replace(/[^A-Za-z0-9._-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file)}`;
}

export async function handleDeliveryFile(req: Request, format: DeliveryFormat, deps: DeliveryDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("delivery.config_invalid");
    return notFound();
  }
  const delivery = deps.delivery;
  if (!deliveryOpenFor(env, delivery)) return notFound();
  // deliveryOpenFor garantiza la base y la carpeta privada.
  const dbUrl = env.DATABASE_URL!;
  const dir = env.DELIVERY_FILES_DIR!;

  const token = sessionTokenFrom(req.headers.get("cookie"), env.APP_ORIGIN);
  if (!token) return seeResult(env.APP_ORIGIN, DELIVERY_PATHS.result);

  try {
    const state = await checkDeliverySession(deps.db(dbUrl), token, delivery);
    if (state !== "authorized") return seeResult(env.APP_ORIGIN, DELIVERY_PATHS.result);
  } catch (e) {
    deps.log("delivery.db_error", { code: sqlStateOf(e) });
    return seeResult(env.APP_ORIGIN, DELIVERY_PATHS.result);
  }

  let body: Buffer;
  try {
    body = await readVerified((deps.storage ?? storageFromDir)(dir), delivery, format);
  } catch (e) {
    deps.log("delivery.file_error", { format, code: e instanceof DeliveryFileError ? e.code : "unknown" });
    return seeResult(env.APP_ORIGIN, DELIVERY_PATHS.fileError);
  }

  // Evidencia técnica mínima: el servidor armó la respuesta con el archivo verificado. No prueba lectura ni
  // descarga terminada en el navegador (por eso roadmap_download_success y roadmap_delivery_success son NA).
  deps.log("delivery.served", { format });
  // Analítica (DEV-13): abrir la guía HTML con sesión vigente. Abrir no es leer. Nunca frena la entrega.
  if (format === "html") {
    await recordStandalone(deps.db(dbUrl), analyticsContext(env, (code) => deps.log("analytics.record_failed", { code })), {
      name: "roadmap_guide_open",
      resource: { id: delivery.id, version: delivery.version },
    });
  }
  const headers: Record<string, string> = {
    ...PRIVATE_HEADERS,
    "content-length": String(body.length),
  };
  if (format === "pdf") {
    headers["content-type"] = "application/pdf";
    headers["content-disposition"] = attachment(delivery.pdf.file);
  } else {
    headers["content-type"] = "text/html; charset=utf-8";
    headers["content-security-policy"] = guideCsp(body);
    headers["cross-origin-opener-policy"] = "same-origin";
  }
  return new Response(new Uint8Array(body), { status: 200, headers });
}
