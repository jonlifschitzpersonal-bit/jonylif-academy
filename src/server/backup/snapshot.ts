import type pg from "pg";
import { BACKUP_TABLES } from "./tables.ts";

/**
 * Exportación lógica y restauración de los datos de la academia (DEV-16, ADR-0021).
 * - La copia guarda solo DATOS de las tablas de BACKUP_TABLES y la lista de migraciones aplicadas. Esquema, roles
 *   y permisos salen de las migraciones del repo en esa versión: se restaura sobre una base recién migrada.
 * - Se lee en una sola transacción REPEATABLE READ de solo lectura: todas las tablas en el mismo instante.
 * - Restaurar nunca reenvía correos: lo que estaba pendiente en la cola queda cancelado y sin contenido.
 */
export type AppliedMigration = { version: string; name: string; checksum: string };
export type Snapshot = {
  format: "jonylif-academy-backup";
  version: 1;
  createdAt: string;
  env: string;
  migrations: AppliedMigration[];
  tables: Record<string, unknown[]>;
};

const ident = (s: string) => {
  if (!/^[a-z_]+$/.test(s)) throw new Error(`Identificador inválido: ${s}`);
  return s;
};

export async function exportSnapshot(client: pg.ClientBase, env: string, now = new Date()): Promise<Snapshot> {
  await client.query("begin isolation level repeatable read read only");
  try {
    const { rows: migrations } = await client.query<AppliedMigration>(
      "select version, name, checksum from academy_migrations.applied order by version",
    );
    const tables: Record<string, unknown[]> = {};
    for (const t of BACKUP_TABLES) {
      const { rows } = await client.query<{ data: unknown[] }>(
        `select coalesce(json_agg(t order by t.${ident(t.key)}), '[]'::json) as data from academy.${ident(t.name)} t`,
      );
      tables[t.name] = rows[0]!.data;
    }
    await client.query("commit");
    return { format: "jonylif-academy-backup", version: 1, createdAt: now.toISOString(), env, migrations, tables };
  } catch (e) {
    // Se relanza el error original; si además falla el rollback, la conexión se cierra igual y PostgreSQL descarta la transacción.
    await client.query("rollback").catch(() => undefined);
    throw e;
  }
}

export function parseSnapshot(plain: Buffer): Snapshot {
  const s = JSON.parse(plain.toString("utf8")) as Snapshot;
  if (s.format !== "jonylif-academy-backup" || s.version !== 1 || !Array.isArray(s.migrations) || typeof s.tables !== "object") {
    throw new Error("Contenido de copia inválido");
  }
  for (const t of BACKUP_TABLES) {
    if (!Array.isArray(s.tables[t.name])) throw new Error(`La copia no trae la tabla ${t.name}`);
  }
  return s;
}

export const schemaVersion = (s: Pick<Snapshot, "migrations">) => s.migrations.at(-1)?.version ?? "0000";

export type RestoreResult = { counts: Record<string, number>; outboxCancelled: number };

/**
 * Restaura sobre una base migrada y VACÍA, con las mismas migraciones (versión y checksum) que la copia.
 * Todo en una transacción: si algo falla, la base queda como estaba. Necesita un rol dueño de las tablas.
 */
export async function restoreSnapshot(client: pg.ClientBase, snap: Snapshot): Promise<RestoreResult> {
  const { rows: applied } = await client.query<AppliedMigration>(
    "select version, name, checksum from academy_migrations.applied order by version",
  );
  const same =
    applied.length === snap.migrations.length &&
    applied.every((m, i) => m.version === snap.migrations[i]!.version && m.checksum === snap.migrations[i]!.checksum);
  if (!same) {
    throw new Error(
      `La base destino no tiene las mismas migraciones que la copia (destino ${applied.at(-1)?.version ?? "ninguna"}, copia ${schemaVersion(snap)})`,
    );
  }
  await client.query("begin");
  try {
    for (const t of BACKUP_TABLES) {
      const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from academy.${ident(t.name)}`);
      if (rows[0]!.n !== 0) throw new Error(`La base destino no está vacía (academy.${t.name}): no se restaura encima de datos`);
    }
    // Este trigger valida altas NUEVAS (la intención tiene que estar confirmada en ese momento). Un acceso histórico
    // cuya intención cambió después es válido: se apaga solo durante la carga, dentro de esta transacción.
    await client.query("alter table academy.resource_access disable trigger resource_access_requires_confirmed");
    const counts: Record<string, number> = {};
    for (const t of BACKUP_TABLES) {
      const name = ident(t.name);
      const data = snap.tables[t.name]!;
      counts[t.name] = data.length;
      if (data.length === 0) continue;
      await client.query(
        `insert into academy.${name} ${t.identity ? "overriding system value " : ""}
         select * from json_populate_recordset(null::academy.${name}, $1::json)`,
        [JSON.stringify(data)],
      );
      if (t.identity) {
        await client.query(
          `select setval(pg_get_serial_sequence('academy.${name}', '${ident(t.key)}'), coalesce(max(${ident(t.key)}), 0) + 1, false) from academy.${name}`,
        );
      }
    }
    await client.query("alter table academy.resource_access enable trigger resource_access_requires_confirmed");
    // Nada de lo restaurado sale por correo: la cola pendiente se cancela y su contenido cifrado se borra.
    const cancelled = await client.query(
      `update academy.outbox set status = 'cancelled', payload_encrypted = null, lease_until = null,
              last_error = 'restaurado desde copia: no se reenvía', updated_at = now()
       where status in ('pending', 'processing')`,
    );
    await client.query("commit");
    return { counts, outboxCancelled: cancelled.rowCount ?? 0 };
  } catch (e) {
    // Se relanza el error original; si además falla el rollback, la conexión se cierra igual y PostgreSQL descarta la transacción.
    await client.query("rollback").catch(() => undefined);
    throw e;
  }
}

/** Resumen para comparar origen y destino sin mostrar datos: cantidades y estados que no pueden perderse. */
export type SnapshotSummary = {
  counts: Record<string, number>;
  revokedIntents: number;
  optedOut: number;
  withdrawnEvents: number;
};

export function summarize(snap: Snapshot): SnapshotSummary {
  const rows = <T>(t: string) => snap.tables[t] as T[];
  return {
    counts: Object.fromEntries(BACKUP_TABLES.map((t) => [t.name, snap.tables[t.name]!.length])),
    revokedIntents: rows<{ status: string }>("intents").filter((r) => r.status === "revoked").length,
    optedOut: rows<{ state: string }>("marketing_preferences").filter((r) => r.state === "opted_out").length,
    withdrawnEvents: rows<{ choice: string }>("consent_events").filter((r) => r.choice === "withdrawn").length,
  };
}

export async function summarizeDatabase(client: pg.ClientBase): Promise<SnapshotSummary> {
  const counts: Record<string, number> = {};
  for (const t of BACKUP_TABLES) {
    const { rows } = await client.query<{ n: number }>(`select count(*)::int as n from academy.${ident(t.name)}`);
    counts[t.name] = rows[0]!.n;
  }
  const { rows } = await client.query<{ revoked: number; opted: number; withdrawn: number }>(`select
     (select count(*)::int from academy.intents where status = 'revoked') as revoked,
     (select count(*)::int from academy.marketing_preferences where state = 'opted_out') as opted,
     (select count(*)::int from academy.consent_events where choice = 'withdrawn') as withdrawn`);
  return { counts, revokedIntents: rows[0]!.revoked, optedOut: rows[0]!.opted, withdrawnEvents: rows[0]!.withdrawn };
}
