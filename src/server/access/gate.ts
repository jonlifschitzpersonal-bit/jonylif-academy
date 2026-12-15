import { parseServerEnv } from "../env.ts";
import { createKeySource, verifyAccessToken, type AccessConfig, type AccessDenial, type KeySource } from "./cloudflare-access.ts";

/**
 * Decide si una petición pasa (DEV-15, ADR-0018). Sin ACCESS_ENFORCED no hace nada (local, CI y producción).
 * Con configuración inválida en staging o con ACCESS_ENFORCED pedido, rechaza todo: falla cerrado.
 */
export type GateResult = { allow: true } | { allow: false; status: 403 | 503; reason: AccessDenial | "config" };

type State = { mode: "off" } | { mode: "broken" } | { mode: "on"; config: AccessConfig; keys: KeySource };

let state: State | null = null;

function load(source: Record<string, string | undefined>): State {
  try {
    const env = parseServerEnv(source);
    if (!env.ACCESS_ENFORCED) return { mode: "off" };
    const config = { teamDomain: env.ACCESS_TEAM_DOMAIN!, aud: env.ACCESS_AUD! };
    return { mode: "on", config, keys: createKeySource(config.teamDomain) };
  } catch {
    // El resto de la app informa el detalle; acá solo importa no dejar pasar si se esperaba protección.
    return source.APP_ENV === "staging" || source.ACCESS_ENFORCED === "true" ? { mode: "broken" } : { mode: "off" };
  }
}

export async function accessGate(
  token: string | null,
  deps: { env?: Record<string, string | undefined>; keys?: KeySource; now?: number } = {},
): Promise<GateResult> {
  const s = deps.env ? load(deps.env) : (state ??= load(process.env));
  if (s.mode === "off") return { allow: true };
  if (s.mode === "broken") return { allow: false, status: 503, reason: "config" };
  const verdict = await verifyAccessToken(token, s.config, deps.keys ?? s.keys, deps.now);
  if (verdict.ok) return { allow: true };
  return { allow: false, status: verdict.reason === "keys_unavailable" ? 503 : 403, reason: verdict.reason };
}
