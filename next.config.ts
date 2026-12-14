import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/**
 * Cabeceras comunes. Mientras no haya contenido aprobado para publicar,
 * todo el sitio responde noindex (no es un control de acceso: ver ADR-0001).
 */
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

export default function config(phase: string): NextConfig {
  const isDevServer = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    reactStrictMode: true,
    poweredByHeader: false,
    productionBrowserSourceMaps: false,
    // Regla del proyecto: no crear configuraciones de agentes. Evita que `next dev` escriba AGENTS.md.
    agentRules: false,
    experimental: { agentUpgrade: false, agentFeedback: false },
    // Las páginas `*.dev.tsx` (laboratorio de componentes) solo existen en `next dev`; nunca entran al build.
    pageExtensions: isDevServer ? ["dev.tsx", "tsx", "ts"] : ["tsx", "ts"],
    async headers() {
      return [{ source: "/:path*", headers: baseHeaders }];
    },
  };
}
