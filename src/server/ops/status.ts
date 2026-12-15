import type pg from "pg";

/**
 * Estado operativo (DEV-13C, ADR-0015 §9; S05_P04 §7). Separado de la analítica: mide si el servicio funciona,
 * no a las personas. Lo lee `npm run ops:status` con el rol academy_reporting, que no ve payloads, destinos ni
 * datos de contactos. No envía alertas a ningún servicio: devuelve el estado y las alertas propuestas para P05.
 *
 * Alertas propuestas (umbrales a validar con volumen real en staging):
 * - base no disponible;
 * - correo pendiente con más de 15 minutos de atraso;
 * - envíos que quedaron en «processing» con el lease vencido (procesador caído);
 * - correos fallidos en las últimas 24 h;
 * - cuota de correo del día o del mes al 80 % o más;
 * - eventos de analítica del día al 80 % o más del tope global.
 * La integridad de los archivos de R00 la controla la entrega en cada pedido (delivery.file_error en el log).
 */
export type OpsLimits = { sendLimitDay: number; sendLimitMonth: number; analyticsDay: number; pendingMaxMinutes?: number };

export type OpsStatus = {
  database: "up" | "down";
  outbox: {
    pending: number;
    oldestPendingMinutes: number | null;
    staleProcessing: number;
    retrying: number;
    failed24h: number;
    acceptedToday: number;
    acceptedMonth: number;
  } | null;
  analytics: { eventsToday: number; rawRows: number; tableBytes: number } | null;
  alerts: string[];
};

export async function readOpsStatus(c: pg.ClientBase, limits: OpsLimits): Promise<OpsStatus> {
  const pendingMax = limits.pendingMaxMinutes ?? 15;
  try {
    await c.query("select 1");
  } catch {
    return { database: "down", outbox: null, analytics: null, alerts: ["La base no responde."] };
  }
  const o = await c.query<{
    pending: number;
    oldest: number | null;
    stale: number;
    retrying: number;
    failed: number;
    today: number;
    month: number;
  }>(
    `select count(*) filter (where status = 'pending')::int as pending,
            (extract(epoch from now() - min(next_attempt_at) filter (where status = 'pending' and next_attempt_at <= now())) / 60)::float8 as oldest,
            count(*) filter (where status = 'processing' and lease_until < now())::int as stale,
            count(*) filter (where status = 'pending' and attempts > 0)::int as retrying,
            count(*) filter (where status = 'failed' and updated_at > now() - interval '24 hours')::int as failed,
            count(*) filter (where status = 'sent' and updated_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')::int as today,
            count(*) filter (where status = 'sent' and updated_at >= date_trunc('month', now() at time zone 'UTC') at time zone 'UTC')::int as month
       from academy.outbox`,
  );
  const a = await c.query<{ today: number; raw: number; bytes: string }>(
    `select count(*) filter (where occurred_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC')::int as today,
            count(*)::int as raw,
            pg_total_relation_size('academy.analytics_events')::text as bytes
       from academy.analytics_events`,
  );
  const ob = o.rows[0]!;
  const an = a.rows[0]!;
  const alerts: string[] = [];
  const oldest = ob.oldest === null ? null : Math.floor(ob.oldest);
  if (oldest !== null && oldest > pendingMax) alerts.push(`Hay correos pendientes con ${oldest} min de atraso (umbral ${pendingMax}).`);
  if (ob.stale > 0) alerts.push(`${ob.stale} envío(s) quedaron en proceso con el lease vencido: ¿se cayó el procesador?`);
  if (ob.failed > 0) alerts.push(`${ob.failed} correo(s) fallaron en las últimas 24 h.`);
  if (ob.today >= 0.8 * limits.sendLimitDay) alerts.push(`Cuota diaria de correo al ${Math.round((100 * ob.today) / limits.sendLimitDay)} %.`);
  if (ob.month >= 0.8 * limits.sendLimitMonth) alerts.push(`Cuota mensual de correo al ${Math.round((100 * ob.month) / limits.sendLimitMonth)} %.`);
  if (an.today >= 0.8 * limits.analyticsDay) alerts.push(`Eventos de analítica del día al ${Math.round((100 * an.today) / limits.analyticsDay)} % del tope.`);
  return {
    database: "up",
    outbox: {
      pending: ob.pending,
      oldestPendingMinutes: oldest,
      staleProcessing: ob.stale,
      retrying: ob.retrying,
      failed24h: ob.failed,
      acceptedToday: ob.today,
      acceptedMonth: ob.month,
    },
    analytics: { eventsToday: an.today, rawRows: an.raw, tableBytes: Number(an.bytes) },
    alerts,
  };
}
