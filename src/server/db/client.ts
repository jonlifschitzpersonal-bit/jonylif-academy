import { readFileSync } from "node:fs";
import pg from "pg";

/**
 * Acceso a PostgreSQL solo desde el servidor (DEV-08). La aplicación usa un rol con privilegios mínimos
 * (hereda de academy_app); la credencial de migración es otra. Pool chico: el plan gratuito limita conexiones.
 * TLS con verificación fuera de local; nunca se registra la URL ni los parámetros de las consultas.
 * DATABASE_CA_FILE (opcional): certificado raíz del proveedor, p. ej. el de Supabase, que firma sus propios
 * certificados (DEV-15, A3). Con él la verificación sigue activa; sin él se usa el almacén de Node.
 */
export type Db = pg.Pool;

export function createDb(url: string, opts: { max?: number; caFile?: string | undefined } = {}): Db {
  const host = new URL(url).hostname;
  const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  const caFile = opts.caFile ?? (process.env.DATABASE_CA_FILE || undefined);
  return new pg.Pool({
    connectionString: url,
    max: opts.max ?? 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    ...(local ? {} : { ssl: { rejectUnauthorized: true, ...(caFile ? { ca: readFileSync(caFile, "utf8") } : {}) } }),
  });
}

/**
 * Ejecuta `fn` en una transacción. Si `fn` lanza, se revierte todo: ninguna alta queda a medias.
 * Las operaciones críticas (intención + verificación + outbox, confirmación + acceso) usan esta única
 * transacción, nunca varias llamadas independientes.
 */
export async function withTransaction<T>(db: Db, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}
