import type { NextConfig } from "next";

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

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  async headers() {
    return [{ source: "/:path*", headers: baseHeaders }];
  },
};

export default nextConfig;
