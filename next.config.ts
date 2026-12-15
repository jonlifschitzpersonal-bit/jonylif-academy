import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { approvedLegalSlugs } from "./src/content/legal";

/**
 * Cabeceras comunes. Mientras la indexación no esté aprobada (INDEXING_ENABLED, validado en
 * src/server/env.ts), todo el sitio responde noindex. No es un control de acceso: ver ADR-0001.
 */
const indexing = process.env.INDEXING_ENABLED === "true";

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(indexing ? [] : [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]),
];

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
    env: { NEXT_PUBLIC_ANALYTICS: analyticsClient ? "1" : "0" },
    poweredByHeader: false,
    productionBrowserSourceMaps: false,
    // Regla del proyecto: no crear configuraciones de agentes. Evita que `next dev` escriba AGENTS.md.
    agentRules: false,
    experimental: { agentUpgrade: false, agentFeedback: false },
    // Las páginas `*.dev.tsx` (laboratorio de componentes) solo existen en `next dev`; nunca entran al build.
    pageExtensions: isDevServer ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
    async headers() {
      return [
        { source: "/:path*", headers: baseHeaders },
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
