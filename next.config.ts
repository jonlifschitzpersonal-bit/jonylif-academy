import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { approvedLegalSlugs } from "./src/content/legal";

/**
 * Cabeceras comunes. El `X-Robots-Tag: noindex` de todo el sitio mientras no haya indexación aprobada lo pone el proxy
 * (src/proxy.ts) al responder, no este archivo: acá se fijaría al armar la release (DEV-16, defecto D3). No es un
 * control de acceso: ver ADR-0001.
 */
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * Política de contenido del sitio (DEV-14, ADR-0016). Solo el propio origen: sin scripts, estilos, fuentes ni
 * conexiones de terceros; sin marcos, plugins, <base> ajeno ni formularios hacia otros sitios.
 * Next.js inyecta scripts en línea para hidratar y no hay nonce: por eso script-src admite 'unsafe-inline'. Desde
 * DEV-16 (defecto D3) las páginas se arman en el servidor al pedirlas, así que un nonce ya es posible; queda como
 * mejora aparte, sin cambio de comportamiento acá.
 * No se aplica en `next dev` (necesita eval) ni a la guía de R00, que lleva su propia política más estricta.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * Eventos del navegador (DEV-13, ADR-0015): se fijan al construir. Solo con ANALYTICS_ENABLED y, en producción,
 * con el aviso de privacidad aprobado. Apagado, el código de envío queda inerte y el minificador lo descarta.
 * El servidor vuelve a decidir en cada evento (src/server/analytics/record.ts): esto no habilita nada por sí solo.
 */
const analyticsClient =
  process.env.ANALYTICS_ENABLED === "true" &&
  (process.env.APP_ENV !== "production" || approvedLegalSlugs().includes("privacidad"));

export default function config(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    reactStrictMode: true,
    // Release para el VPS (DEV-15, ADR-0018): servidor mínimo `node server.js`. Solo al armarla; las pruebas usan `next start`.
    ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
    // La ruta de la guía lee archivos con una ruta dinámica y Turbopack rastrea todo el proyecto. Defensa adicional:
    // nada de esto entra al standalone. El control real es la lista de permitidos de scripts/package-release.ts.
    outputFileTracingExcludes: {
      // El servidor no lee código fuente al correr (solo public/ y la carpeta privada de entregas): src/, scripts/ y
      // db/ ya están compilados en .next/server o no se usan. Sin esto, check:artifacts encuentra en el standalone el
      // laboratorio, los scripts y el esquema del catálogo privado (DEV-15).
      "/*": [
        "src/**",
        "scripts/**",
        "db/**",
        "docs/**",
        "tests/**",
        "test-results/**",
        "reports/**",
        "release/**",
        ".local-mail/**",
        ".github/**",
        "*.md",
        "*.config.{ts,mjs}",
        "vitest.*.ts",
        "tsconfig*.json",
      ],
    },
    env: { NEXT_PUBLIC_ANALYTICS: analyticsClient ? "1" : "0" },
    poweredByHeader: false,
    productionBrowserSourceMaps: false,
    // Regla del proyecto: no crear configuraciones de agentes. Evita que `next dev` escriba AGENTS.md.
    agentRules: false,
    experimental: {
      agentUpgrade: false,
      agentFeedback: false,
      // El proxy de Access (src/proxy.ts, DEV-15) guarda en memoria el cuerpo de cada petición para clonarlo: 10 MB por
      // defecto. Las API aceptan 4 KB (MAX_BODY_BYTES); con 16 KB un cuerpo mayor llega cortado y la API igual
      // responde 413, sin que cada petición pueda ocupar 10 MB.
      proxyClientMaxBodySize: "16kb",
    },
    // Las páginas `*.dev.tsx` (laboratorio de componentes) solo existen en `next dev`; nunca entran al build.
    pageExtensions: isDevServer ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
    async headers() {
      return [
        { source: "/:path*", headers: baseHeaders },
        ...(isDevServer
          ? []
          : [
              {
                // La guía de R00 y las descargas (DEV-17) llevan su propia CSP, más estricta (sandbox).
                source: "/((?!recursos/roadmap/guia$|descargas/).*)",
                headers: [{ key: "Content-Security-Policy", value: contentSecurityPolicy }],
              },
            ]),
        // Confirmación (DEV-10): sin Referer hacia ningún destino, sin caché y nunca indexable.
        {
          source: "/confirmar",
          headers: [
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "Cache-Control", value: "no-store" },
            { key: "X-Robots-Tag", value: "noindex, nofollow" },
          ],
        },
        // Baja de novedades (DEV-12): mismo tratamiento que la confirmación.
        {
          source: "/novedades/baja",
          headers: [
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "Cache-Control", value: "no-store" },
            { key: "X-Robots-Tag", value: "noindex, nofollow" },
          ],
        },
        // Entrega protegida de R00 (DEV-11): privada, sin caché compartida, sin Referer y nunca indexable.
        {
          source: "/recursos/roadmap/:entrega(gracias|guia|descarga)",
          headers: [
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "Cache-Control", value: "private, no-store" },
            { key: "X-Robots-Tag", value: "noindex, nofollow" },
          ],
        },
      ];
    },
  };
}
