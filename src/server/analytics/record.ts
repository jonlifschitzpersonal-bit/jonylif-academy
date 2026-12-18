import type pg from "pg";
import { privacyCovers } from "@/content/legal";
import type { Attribution } from "@/domain/analytics/campaigns";
import { ANALYTICS_SCHEMA_VERSION, EVENTS, type ClientEventName, type PageKey, type ServerEventName } from "@/domain/analytics/events";
import type { Db } from "@/server/db/client";
import type { ServerEnv } from "@/server/env";

/**
 * Registro de eventos (DEV-13B, ADR-0015). Tres modos:
 * - apagado (por defecto): `AnalyticsContext` null → no se escribe nada (no-op);
 * - de prueba: las pruebas leen la tabla de una base desechable o inyectan su propio registro en los handlers;
 * - persistente: con ANALYTICS_ENABLED y, en producción, el aviso de privacidad aprobado.
 *
 * Los eventos de negocio se escriben DENTRO de la transacción de la solicitud o de la confirmación, en el punto
 * exacto de la transición (intención nueva, pendiente → confirmada). Por eso cuentan una sola vez: un replay, un
 * doble clic o dos confirmaciones simultáneas no repiten la transición. Van aislados con un SAVEPOINT: si el
 * registro falla, se deshace solo el evento y la solicitud sigue (la métrica perdida se reconoce en el reporte;
 * la persona no ve ningún error).
 */
export type AnalyticsContext = { environment: ServerEnv["APP_ENV"]; onError?: (code: string) => void };

export type AnalyticsEvent = {
  name: ServerEventName | ClientEventName;
  page?: PageKey | undefined;
  resource?: { id: string; version: string } | undefined;
  /** Día local de la solicitud (YYYY-MM-DD), solo en confirmaciones. */
  cohortDate?: string | undefined;
  attribution?: Attribution | null | undefined;
};

/** ¿Se registra en este entorno? Configuración de servidor, evaluada en cada petición. */
export function analyticsOpenFor(env: ServerEnv): boolean {
  if (!env.ANALYTICS_ENABLED || !env.DATABASE_URL || !env.RATE_LIMIT_SECRET) return false;
  // Producción: sin un aviso de privacidad aprobado que cubra la analítica no se colectan eventos reales (S05_P04 §4).
  // La v1 cubre solo el sitio informativo (ADR-0026).
  if (env.APP_ENV === "production" && !privacyCovers("analitica")) return false;
  return true;
}

export function analyticsContext(env: ServerEnv, onError?: (code: string) => void): AnalyticsContext | null {
  if (!analyticsOpenFor(env)) return null;
  return onError ? { environment: env.APP_ENV, onError } : { environment: env.APP_ENV };
}

const INSERT = `insert into academy.analytics_events
  (schema_version, event_name, emitter, environment, page_key, purpose, resource_id, resource_version, cohort_date,
   utm_source, utm_medium, utm_campaign, utm_content, utm_term)
  values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`;

function params(ctx: AnalyticsContext, e: AnalyticsEvent): unknown[] {
  const spec = EVENTS[e.name];
  const a = e.attribution ?? null;
  return [
    ANALYTICS_SCHEMA_VERSION,
    e.name,
    spec.emitter,
    ctx.environment,
    e.page ?? null,
    "purpose" in spec ? spec.purpose : null,
    e.resource?.id ?? null,
    e.resource?.version ?? null,
    e.cohortDate ?? null,
    a?.source ?? null,
    a?.medium ?? null,
    a?.campaign ?? null,
    a?.content ?? null,
    a?.term ?? null,
  ];
}

function codeOf(e: unknown): string {
  const code = (e as { code?: unknown }).code;
  return typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : "unknown";
}

/** Dentro de una transacción de negocio. Nunca la hace fallar. */
export async function recordInTransaction(c: pg.ClientBase, ctx: AnalyticsContext | null, e: AnalyticsEvent): Promise<boolean> {
  if (!ctx) return false;
  await c.query("savepoint analytics_event");
  try {
    await c.query(INSERT, params(ctx, e));
    await c.query("release savepoint analytics_event");
    return true;
  } catch (err) {
    // Si ni siquiera se puede volver al savepoint, la conexión está rota y la transacción falla igual.
    await c.query("rollback to savepoint analytics_event");
    ctx.onError?.(codeOf(err));
    return false;
  }
}

/** Fuera de una transacción (eventos del navegador, apertura de la guía). Nunca lanza. */
export async function recordStandalone(db: Db | pg.ClientBase, ctx: AnalyticsContext | null, e: AnalyticsEvent): Promise<boolean> {
  if (!ctx) return false;
  try {
    await db.query(INSERT, params(ctx, e));
    return true;
  } catch (err) {
    ctx.onError?.(codeOf(err));
    return false;
  }
}

/** Campaña guardada con la solicitud (solo con analítica encendida). La lee la confirmación. */
export async function saveAttribution(c: pg.ClientBase, ctx: AnalyticsContext | null, intentId: string, a: Attribution | null): Promise<void> {
  if (!ctx || !a) return;
  await c.query("savepoint analytics_attribution");
  try {
    await c.query(
      `insert into academy.intent_attribution (intent_id, utm_source, utm_medium, utm_campaign, utm_content, utm_term)
       values ($1, $2, $3, $4, $5, $6) on conflict (intent_id) do nothing`,
      [intentId, a.source, a.medium, a.campaign, a.content ?? null, a.term ?? null],
    );
    await c.query("release savepoint analytics_attribution");
  } catch (err) {
    await c.query("rollback to savepoint analytics_attribution");
    ctx.onError?.(codeOf(err));
  }
}

export async function loadAttribution(c: pg.ClientBase, ctx: AnalyticsContext | null, intentId: string): Promise<Attribution | null> {
  if (!ctx) return null;
  await c.query("savepoint analytics_attribution");
  let r: pg.QueryResult<{ s: string; m: string; c: string; ct: string | null; t: string | null }>;
  try {
    r = await c.query(
      `select utm_source as s, utm_medium as m, utm_campaign as c, utm_content as ct, utm_term as t
         from academy.intent_attribution where intent_id = $1`,
      [intentId],
    );
    await c.query("release savepoint analytics_attribution");
  } catch (err) {
    await c.query("rollback to savepoint analytics_attribution");
    ctx.onError?.(codeOf(err));
    return null;
  }
  const row = r.rows[0];
  if (!row) return null;
  const a: Attribution = { source: row.s, medium: row.m, campaign: row.c };
  if (row.ct) a.content = row.ct;
  if (row.t) a.term = row.t;
  return a;
}
