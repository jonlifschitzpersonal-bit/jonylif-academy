import { createHash } from "node:crypto";
import { open, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { DELIVERY_FILE_RE, type Delivery, type DeliveryFormat } from "@/domain/catalog/delivery";
import { RESOURCE_ID_RE, VERSION_RE } from "@/domain/catalog/schema";

/**
 * Lectura de archivos de entrega protegida (DEV-11, ADR-0013). La ruta física sale SOLO del manifiesto aprobado
 * (id + versión + nombre validados), nunca del pedido: no hay path traversal posible. Antes de enviar un byte se
 * comprueban tamaño y SHA-256; cualquier diferencia es un error y no se anuncia éxito.
 */
export type DeliveryErrorCode = "missing" | "size" | "checksum" | "read" | "config";

export class DeliveryFileError extends Error {
  override name = "DeliveryFileError";
  readonly code: DeliveryErrorCode;
  constructor(code: DeliveryErrorCode) {
    super(`entrega: ${code}`);
    this.code = code;
  }
}

export type DeliveryStorage = {
  /** Lee el archivo completo; falla si supera `maxBytes`. */
  read(id: string, version: string, file: string, maxBytes: number): Promise<Buffer>;
  /** Tamaño del archivo si existe y es un archivo; null si no (o si el nombre no es válido). No lee el contenido. */
  size(id: string, version: string, file: string): Promise<number | null>;
};

/** Ruta física <root>/<id>/<versión>/<archivo>, solo con datos validados por patrón y siempre dentro de root. */
function privatePath(root: string, id: string, version: string, file: string): string {
  if (!RESOURCE_ID_RE.test(id) || !VERSION_RE.test(version) || !DELIVERY_FILE_RE.test(file) || file.includes("..")) {
    throw new DeliveryFileError("config");
  }
  const path = resolve(root, id, version, file);
  if (!path.startsWith(root + sep)) throw new DeliveryFileError("config");
  return path;
}

/** Carpeta privada del servidor: <dir>/<id>/<versión>/<archivo>. */
export function filesystemStorage(dir: string): DeliveryStorage {
  const root = resolve(dir);
  return {
    async size(id, version, file) {
      try {
        const s = await stat(privatePath(root, id, version, file));
        return s.isFile() ? s.size : null;
      } catch {
        return null;
      }
    },
    async read(id, version, file, maxBytes) {
      const path = privatePath(root, id, version, file);
      let handle;
      try {
        handle = await open(path, "r");
      } catch (e) {
        throw new DeliveryFileError((e as { code?: string }).code === "ENOENT" ? "missing" : "read");
      }
      try {
        const { size, isFile } = await handle.stat().then((s) => ({ size: s.size, isFile: s.isFile() }));
        if (!isFile) throw new DeliveryFileError("missing");
        if (size > maxBytes) throw new DeliveryFileError("size");
        return await handle.readFile();
      } catch (e) {
        throw e instanceof DeliveryFileError ? e : new DeliveryFileError("read");
      } finally {
        // Ignorado a propósito: el resultado (bytes o error) ya está decidido; cerrar solo libera el descriptor.
        await handle.close().catch(() => undefined);
      }
    },
  };
}

/**
 * Archivos de la app y su carpeta pública: DELIVERY_FILES_DIR nunca puede estar dentro, ni contenerla
 * (se serviría como estático o entraría a un artefacto).
 */
export function storageFromDir(dir: string, appRoot = process.cwd()): DeliveryStorage {
  const root = resolve(dir);
  const app = resolve(appRoot);
  if (root === app || root.startsWith(app + sep) || app.startsWith(root + sep)) throw new DeliveryFileError("config");
  return filesystemStorage(root);
}

/** Archivo aprobado: nombre simple, tamaño y SHA-256 (del manifiesto de entrega o del catálogo público). */
export type ApprovedFileRef = { file: string; bytes: number; sha256: string };

/** Lee y verifica tamaño y SHA-256 contra lo aprobado. Cualquier diferencia es un error, nunca un envío. */
export async function readVerifiedFile(storage: DeliveryStorage, id: string, version: string, f: ApprovedFileRef): Promise<Buffer> {
  const body = await storage.read(id, version, f.file, f.bytes);
  if (body.length !== f.bytes) throw new DeliveryFileError("size");
  if (createHash("sha256").update(body).digest("hex") !== f.sha256) throw new DeliveryFileError("checksum");
  return body;
}

/** Lee y verifica tamaño y SHA-256 contra el manifiesto aprobado. */
export function readVerified(storage: DeliveryStorage, delivery: Delivery, format: DeliveryFormat): Promise<Buffer> {
  return readVerifiedFile(storage, delivery.id, delivery.version, delivery[format]);
}
