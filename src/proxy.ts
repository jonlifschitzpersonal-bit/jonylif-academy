import { NextResponse, type NextRequest } from "next/server";
import { accessGate } from "@/server/access/gate";
import { maintenanceEnabled, maintenanceResponse } from "@/server/maintenance";
import { indexingEnabled } from "@/server/site";

/** Se lee una vez: prender o apagar el mantenimiento requiere reiniciar el servicio (ADR-0021). */
const MAINTENANCE = maintenanceEnabled();

/**
 * Sin indexación aprobada, toda respuesta lleva `X-Robots-Tag: noindex, nofollow` (DEV-16, defecto D3). Se decide al
 * arrancar, no al armar la release. Las rutas que nunca se indexan (confirmación, baja, entrega) la llevan siempre,
 * desde next.config.ts.
 */
const NOINDEX = !indexingEnabled();

function robots<T extends Response>(res: T): T {
  if (NOINDEX) res.headers.set("x-robots-tag", "noindex, nofollow");
  return res;
}

/**
 * Tope del cuerpo que el proxy guarda en memoria: igual a `proxyClientMaxBodySize` en next.config.ts. Las API
 * aceptan como mucho 4 KB; un cuerpo declarado mayor que este tope se rechaza acá con el mismo 413 que darían
 * ellas, porque más allá del tope Next lo recortaría y la API ya no vería su tamaño real.
 */
const PROXY_BODY_LIMIT = 16 * 1024;

/**
 * Antes de cada petición (DEV-15, ADR-0018): en staging exige el JWT de Cloudflare Access. Sin `matcher` a
 * propósito: cubre páginas, API, descargas y archivos estáticos. Fuera de staging solo aplica el tope del cuerpo.
 * Nunca registra el token ni la causa en la respuesta.
 */
export async function proxy(request: NextRequest) {
  const gate = await accessGate(request.headers.get("cf-access-jwt-assertion"));
  if (!gate.allow) {
    return robots(
      new NextResponse(gate.status === 503 ? "Servicio no disponible." : "Acceso restringido.", {
        status: gate.status,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      }),
    );
  }
  // Después de Access: en staging, ni la página de mantenimiento se ve sin login.
  if (MAINTENANCE) return maintenanceResponse(request.nextUrl.pathname);
  const declared = request.headers.get("content-length");
  if (declared !== null && !(Number(declared) <= PROXY_BODY_LIMIT)) {
    return robots(NextResponse.json({ error: "invalid_request" }, { status: 413, headers: { "cache-control": "no-store" } }));
  }
  return robots(NextResponse.next());
}
