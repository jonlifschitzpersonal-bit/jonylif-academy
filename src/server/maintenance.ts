/**
 * Modo mantenimiento (DEV-16, ADR-0021): cierra el sitio en segundos sin tocar datos. Es la vuelta atrás inicial
 * cuando no hay una versión anterior buena, o mientras se investiga un incidente (P05 §9 y §10).
 * - Toda ruta responde 503 con una página neutra (o JSON en /api): no hay formularios, ni captación, ni descargas.
 * - El procesador de correos no envía mientras dure (sale sin hacer nada); las copias de la base siguen.
 * - Se prende con MAINTENANCE_MODE=true en la configuración del entorno y un reinicio del servicio.
 * La página no carga nada externo ni del build: funciona aunque la release esté rota.
 */
export const MAINTENANCE_RETRY_AFTER_SECONDS = 600;

const HEADERS = {
  "cache-control": "no-store",
  "retry-after": String(MAINTENANCE_RETRY_AFTER_SECONDS),
  "x-robots-tag": "noindex",
};

const PAGE = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>jonylif academy · En mantenimiento</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif;
         background: Canvas; color: CanvasText; line-height: 1.5; }
  main { max-width: 32rem; padding: 2rem 1.5rem; }
  h1 { font-size: 1.75rem; font-weight: 600; margin: 0 0 0.75rem; }
  p { margin: 0 0 0.75rem; }
</style>
</head>
<body>
<main>
<p>jonylif academy</p>
<h1>Estamos haciendo un mantenimiento.</h1>
<p>El sitio no está disponible en este momento. Volvé a intentar en un rato.</p>
</main>
</body>
</html>
`;

export function maintenanceEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAINTENANCE_MODE === "true";
}

export function maintenanceResponse(pathname: string): Response {
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return new Response(JSON.stringify({ error: "maintenance" }), {
      status: 503,
      headers: { ...HEADERS, "content-type": "application/json; charset=utf-8" },
    });
  }
  return new Response(PAGE, { status: 503, headers: { ...HEADERS, "content-type": "text/html; charset=utf-8" } });
}
