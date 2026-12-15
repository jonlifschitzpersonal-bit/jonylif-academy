import { createDb, type Db } from "./client";

/**
 * Pool único por proceso para los Route Handlers. Se crea al primer uso (nunca durante el build) y
 * sobrevive a las recargas de `next dev` para no agotar conexiones.
 */
const store = globalThis as typeof globalThis & { __academyDb?: { url: string; db: Db } };

export function appDb(url: string): Db {
  if (!store.__academyDb || store.__academyDb.url !== url) {
    store.__academyDb = { url, db: createDb(url) };
  }
  return store.__academyDb.db;
}
