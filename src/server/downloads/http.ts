import { resourceHref } from "@/domain/catalog/library";
import type { PublicCatalog, PublicResource } from "@/domain/catalog/schema";
import { DeliveryFileError, readVerifiedFile, storageFromDir, type DeliveryStorage } from "@/server/delivery/storage";
import type { ServerEnv } from "@/server/env";

/**
 * Descarga directa de kits libres (DEV-17, ADR-0022): GET /descargas/<slug>/<versión>/<archivo>.
 *
 * - Solo existe lo que está en el catálogo PÚBLICO verificado (aprobación de descarga por versión y SHA-256). Todo lo
 *   demás —borradores, otra versión, otro nombre, R00— es 404 real, igual que con el flag apagado.
 * - La ruta física sale del catálogo (id + versión + nombre validados), nunca del pedido.
 * - Antes de enviar un byte se comprueban tamaño y SHA-256. Si algo falla, no se envía nada: 303 a la ficha con un
 *   aviso de error (`?descarga=error`), sin detalles.
 * - Sin correo ni registro: los kits libres no piden datos (product-scope).
 * - Sin caché compartida (`private`): retirar una versión surte efecto en cuanto la release nueva está arriba, sin
 *   depender de purgar Cloudflare. El navegador revalida con el ETag (el SHA-256).
 */
export type DownloadDeps = {
  env: () => ServerEnv;
  catalog: PublicCatalog;
  storage?: (dir: string) => DeliveryStorage;
  log: (event: string, detail?: Record<string, string | number>) => void;
};

export type DownloadParams = { slug: string; version: string; file: string };

const CONTENT_TYPES = {
  zip: "application/zip",
  pdf: "application/pdf",
  html: "text/html; charset=utf-8",
} as const;

const BASE_HEADERS = {
  "x-robots-tag": "noindex, nofollow",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
} as const;

/** Mensaje para el aviso de la ficha cuando la descarga falló (marca sin datos en la URL). */
export const DOWNLOAD_ERROR_PARAM = "descarga";

/** ¿Está abierta la descarga directa en este servidor? (flag + carpeta privada). Se evalúa en cada pedido. */
export function downloadsOpenFor(env: ServerEnv): env is ServerEnv & { DELIVERY_FILES_DIR: string } {
  return env.DOWNLOADS_ENABLED && env.STORAGE_MODE === "filesystem" && env.DELIVERY_FILES_DIR !== undefined;
}

/** El archivo pedido, solo si figura tal cual en el catálogo público. */
export function findDownload(catalog: PublicCatalog, p: DownloadParams) {
  const href = `/descargas/${p.slug}/${p.version}/${p.file}`;
  for (const resource of catalog.resources) {
    if (resource.slug !== p.slug || resource.version !== p.version) continue;
    const download = resource.downloads.find((d) => d.href === href);
    if (download) return { resource, download, file: p.file };
  }
  return null;
}

/**
 * ¿Puede la ficha ofrecer la descarga? Flag abierto y cada archivo presente con el tamaño aprobado. El checksum se
 * comprueba al descargar (leer el archivo en cada visita a la ficha no hace falta).
 */
export async function downloadsReady(env: ServerEnv, resource: PublicResource, storage = storageFromDir): Promise<boolean> {
  if (!downloadsOpenFor(env) || resource.downloads.length === 0) return false;
  try {
    const s = storage(env.DELIVERY_FILES_DIR);
    for (const d of resource.downloads) {
      const name = d.href.slice(d.href.lastIndexOf("/") + 1);
      if ((await s.size(resource.id, resource.version, name)) !== d.bytes) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function notFound(): Response {
  return new Response("No encontrado", {
    status: 404,
    headers: { ...BASE_HEADERS, "cache-control": "private, no-store", "content-type": "text/plain; charset=utf-8" },
  });
}

/** filename ASCII de respaldo + filename* UTF-8 (RFC 6266); el nombre sale del catálogo validado. */
function attachment(file: string): string {
  return `attachment; filename="${file.replace(/[^A-Za-z0-9._-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file)}`;
}

export async function handleResourceDownload(req: Request, params: DownloadParams, deps: DownloadDeps): Promise<Response> {
  let env: ServerEnv;
  try {
    env = deps.env();
  } catch {
    deps.log("download.config_invalid");
    return notFound();
  }
  if (!downloadsOpenFor(env)) return notFound();

  const found = findDownload(deps.catalog, params);
  if (!found) return notFound();
  const { resource, download, file } = found;

  const etag = `"${download.sha256}"`;
  const cacheHeaders = { ...BASE_HEADERS, "cache-control": "private, no-cache", etag };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: cacheHeaders });

  let body: Buffer;
  try {
    const storage = (deps.storage ?? storageFromDir)(env.DELIVERY_FILES_DIR);
    body = await readVerifiedFile(storage, resource.id, resource.version, { file, bytes: download.bytes, sha256: download.sha256 });
  } catch (e) {
    deps.log("download.file_error", { id: resource.id, format: download.format, code: e instanceof DeliveryFileError ? e.code : "unknown" });
    const back = new URL(resourceHref(resource, "/recursos"), env.APP_ORIGIN);
    back.searchParams.set(DOWNLOAD_ERROR_PARAM, "error");
    return new Response(null, {
      status: 303,
      headers: { ...BASE_HEADERS, "cache-control": "private, no-store", location: back.toString() },
    });
  }

  // Evidencia técnica mínima: se armó la respuesta con el archivo verificado. No prueba una descarga terminada.
  deps.log("download.served", { id: resource.id, version: resource.version, format: download.format });
  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      ...cacheHeaders,
      "content-type": CONTENT_TYPES[download.format],
      "content-disposition": attachment(file),
      "content-length": String(body.length),
      // Si un navegador abriera el archivo en vez de guardarlo (p. ej. una demo HTML), queda aislado del sitio.
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}
