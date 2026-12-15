import type { Db } from "../db/client.ts";
import { withTransaction } from "../db/client.ts";

/**
 * Retención de la analítica (DEV-13C, ADR-0015 §8). PROPUESTA sujeta al gate Legal: no se programa sola.
 * La ejecuta `npm run analytics:retention` con el rol academy_retention (nunca el de la app ni el de migración).
 *
 * - Eventos sueltos: se conservan RAW_DAYS días. Al vencer, se MUEVEN a totales por día local (sin
 *   identificadores) y se borran, en la misma sentencia: un evento no puede quedar en los dos lados ni contarse
 *   dos veces, aunque dos ejecuciones corran a la vez (la segunda espera y ya no encuentra las filas).
 * - Totales diarios: se conservan AGGREGATE_MONTHS meses y después se borran.
 * - No toca contactos, intenciones, consentimientos, campañas de solicitudes ni registros de seguridad: cada
 *   finalidad tiene su propia política. Las copias de respaldo siguen la política del proveedor (ver docs).
 */
export const RAW_DAYS = 30;
export const AGGREGATE_MONTHS = 12;
export const REPORT_TIME_ZONE = "America/Argentina/Buenos_Aires";

export type RetentionResult = { movedEvents: number; dailyRows: number; deletedDailyRows: number };

const DIMENSIONS =
  "environment, schema_version, event_name, emitter, page_key, purpose, resource_id, resource_version, cohort_date, utm_source, utm_medium, utm_campaign, utm_content, utm_term";

export async function applyRetention(db: Db, opts: { rawDays?: number; aggregateMonths?: number } = {}): Promise<RetentionResult> {
  const rawDays = opts.rawDays ?? RAW_DAYS;
  const months = opts.aggregateMonths ?? AGGREGATE_MONTHS;
  return withTransaction(db, async (c) => {
    const moved = await c.query<{ moved: number; rows: number }>(
      `with moved as (
         delete from academy.analytics_events where occurred_at < now() - make_interval(days => $1::int) returning *
       ), ins as (
         insert into academy.analytics_daily (day, ${DIMENSIONS}, events)
         select (occurred_at at time zone '${REPORT_TIME_ZONE}')::date, ${DIMENSIONS}, count(*)::int
           from moved
          group by (occurred_at at time zone '${REPORT_TIME_ZONE}')::date, ${DIMENSIONS}
         returning 1
       )
       select (select count(*) from moved)::int as moved, (select count(*) from ins)::int as rows`,
      [rawDays],
    );
    const old = await c.query(
      `delete from academy.analytics_daily
        where day < ((now() at time zone '${REPORT_TIME_ZONE}')::date - make_interval(months => $1::int))::date`,
      [months],
    );
    return { movedEvents: moved.rows[0]!.moved, dailyRows: moved.rows[0]!.rows, deletedDailyRows: old.rowCount ?? 0 };
  });
}
