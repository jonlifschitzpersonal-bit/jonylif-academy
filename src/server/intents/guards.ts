import type pg from "pg";

/**
 * Piezas transaccionales compartidas por alta, recuperación y confirmación (DEV-09/10).
 * Siempre dentro de la transacción del llamador.
 */

/**
 * Idempotencia: reclama (operación, clave). «claimed» = primera vez; «replay» = misma clave y mismo contenido
 * ya resuelto; «conflict» = misma clave con otro contenido. Una clave en uso por otra transacción espera.
 */
export async function claimIdempotency(
  c: pg.ClientBase,
  operation: string,
  keyHash: Buffer,
  payload: Buffer,
  ttl = "24 hours",
): Promise<"claimed" | "replay" | "conflict"> {
  await c.query(`delete from academy.request_idempotency where operation = $1 and key_hash = $2 and expires_at <= now()`, [
    operation,
    keyHash,
  ]);
  const claimed = await c.query(
    `insert into academy.request_idempotency (operation, key_hash, fingerprint, expires_at)
     values ($1, $2, $3, now() + $4::interval)
     on conflict (operation, key_hash) do nothing`,
    [operation, keyHash, payload, ttl],
  );
  if (claimed.rowCount === 1) return "claimed";
  const prev = await c.query<{ fingerprint: Buffer; result: unknown }>(
    `select fingerprint, result from academy.request_idempotency where operation = $1 and key_hash = $2`,
    [operation, keyHash],
  );
  const row = prev.rows[0];
  if (!row || !row.fingerprint.equals(payload)) return "conflict";
  if (row.result === null) throw new Error("idempotency row without result");
  return "replay";
}

export async function storeIdempotentResult(c: pg.ClientBase, operation: string, keyHash: Buffer, result: unknown) {
  await c.query(`update academy.request_idempotency set result = $3 where operation = $1 and key_hash = $2`, [
    operation,
    keyHash,
    JSON.stringify(result),
  ]);
}

export type RateBucket = { bucket: Buffer; seconds: number; max: number };

/**
 * Suma uno a cada contador (ventana fija) y devuelve los segundos de espera del primero que se excede, o null.
 * Orden fijo de los buckets en todas las operaciones (global primero): sin interbloqueos entre contadores.
 */
export async function takeRateLimits(c: pg.ClientBase, buckets: RateBucket[]): Promise<number | null> {
  for (const b of buckets) {
    const r = await c.query<{ count: number; retry_after: number }>(
      `insert into academy.rate_limits (bucket, window_start, count, expires_at)
       select $1, w.start, 1, w.start + make_interval(secs => $2::int)
         from (select to_timestamp(floor(extract(epoch from now()) / $2::int) * $2::int) as start) w
       on conflict (bucket, window_start) do update set count = academy.rate_limits.count + 1
       returning count, ceil(extract(epoch from (expires_at - now())))::int as retry_after`,
      [b.bucket, b.seconds],
    );
    const row = r.rows[0]!;
    if (row.count > b.max) return Math.max(1, row.retry_after);
  }
  return null;
}
