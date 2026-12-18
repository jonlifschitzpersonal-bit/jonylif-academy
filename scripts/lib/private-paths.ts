import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Rutas del catálogo PRIVADO y de sus portadas (fuera del repo). Orden: variable de entorno, carpeta privada de
 * recursos (versiones publicables, runbook de recursos) y paquete del handoff (borradores de referencia).
 * En CI no existe ninguna: quien las usa tiene que comprobarlo.
 */
const sibling = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const HANDOFF = "jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0";

function firstExisting(candidates: [string, ...string[]]): string {
  return candidates.find((path) => existsSync(path)) ?? candidates[0];
}

export function privateCatalogPath(): string {
  return (
    process.env.PRIVATE_CATALOG_PATH ??
    firstExisting([sibling("jonylif-academy-ops/recursos/catalog.private.json"), sibling(`${HANDOFF}/private/catalog.internal.json`)])
  );
}

export function privateAssetsDir(): string {
  return process.env.PRIVATE_ASSETS_DIR ?? firstExisting([sibling("jonylif-academy-ops/recursos/portadas"), sibling(`${HANDOFF}/assets`)]);
}
