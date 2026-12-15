import type pg from "pg";
import type { Delivery } from "@/domain/catalog/delivery";
import type { Db } from "@/server/db/client";
import { hashToken, newToken } from "@/server/verification/tokens";

/**
 * Derecho de acceso y sesión de descarga de R00 (DEV-11, ADR-0013, S05_P03 §7).
 * - Derecho (`resource_access`): persistente, uno por intención + recurso + versión. La base exige que la
 *   intención esté confirmada (trigger de ADR-0010) y sea del roadmap (FK por propósito).
 * - Sesión (`access_sessions`): breve, credencial opaca guardada como hash. Una sola vigente por derecho:
 *   abrir una nueva revoca las anteriores.
 * Se abre DENTRO de la transacción de la confirmación: si algo falla, no queda confirmación sin acceso ni
 * acceso sin confirmación. Un derecho revocado no se reabre solo (revocar es una decisión humana).
 */
export type SessionPolicy = { delivery: Pick<Delivery, "id" | "version">; ttlMinutes: number };

export async function openDeliverySession(
  c: pg.PoolClient,
  intentId: string,
  policy: SessionPolicy,
): Promise<{ token: string } | null> {
  const { id, version } = policy.delivery;
  await c.query(
    `insert into academy.resource_access (intent_id, resource_id, version) values ($1, $2, $3)
     on conflict (intent_id, resource_id, version) do nothing`,
    [intentId, id, version],
  );
  const grant = await c.query<{ id: string; revoked: boolean }>(
    `select id, revoked_at is not null as revoked from academy.resource_access
      where intent_id = $1 and resource_id = $2 and version = $3`,
    [intentId, id, version],
  );
  const g = grant.rows[0];
  if (!g || g.revoked) return null;
  await c.query(`update academy.access_sessions set revoked_at = now() where grant_id = $1 and revoked_at is null`, [g.id]);
  const { token, hash } = newToken();
  await c.query(
    `insert into academy.access_sessions (grant_id, token_hash, expires_at)
     values ($1, $2, now() + make_interval(mins => $3))`,
    [g.id, hash, policy.ttlMinutes],
  );
  return { token };
}

/**
 * Estado de una credencial de sesión, revalidado en CADA pedido (reloj de la base):
 * - authorized: sesión vigente, derecho vigente, intención confirmada y misma versión aprobada que hoy.
 * - no_access: sin sesión, sesión vencida o revocada, o derecho de otra versión (se recupera con un enlace nuevo).
 * - denied: derecho revocado o intención que ya no está confirmada (un enlace nuevo no lo arregla).
 */
export type AccessState = "authorized" | "no_access" | "denied";

export async function checkDeliverySession(db: Db, token: string | null, delivery: Pick<Delivery, "id" | "version">): Promise<AccessState> {
  if (!token) return "no_access";
  const found = await db.query<{
    live: boolean;
    session_revoked: boolean;
    grant_revoked: boolean;
    resource_id: string;
    version: string;
    status: string;
  }>(
    `select s.expires_at > now() as live, s.revoked_at is not null as session_revoked,
            g.revoked_at is not null as grant_revoked, g.resource_id, g.version, i.status
       from academy.access_sessions s
       join academy.resource_access g on g.id = s.grant_id
       join academy.intents i on i.id = g.intent_id
      where s.token_hash = $1`,
    [hashToken(token)],
  );
  const s = found.rows[0];
  if (!s) return "no_access";
  if (s.grant_revoked || s.status !== "confirmed") return "denied";
  if (!s.live || s.session_revoked) return "no_access";
  if (s.resource_id !== delivery.id || s.version !== delivery.version) return "no_access";
  return "authorized";
}
