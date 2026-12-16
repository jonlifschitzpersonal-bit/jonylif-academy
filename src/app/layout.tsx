import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { siteIndexing } from "@/server/site";
import { fontVariables } from "@/styles/fonts";
import "./globals.css";

/**
 * Se calcula en cada armado de página (DEV-16, defecto D3). Las páginas públicas se arman al pedirlas
 * (`dynamic = "force-dynamic"` en cada una), así que `robots` y `canonical` salen de la configuración del servidor, no
 * de la del armado de la release. El 404 sigue armado de antemano: siempre es `noindex`.
 * Sin indexación aprobada: noindex y sin canonical (no hay dominio aprobado). Con indexación, metadataBase
 * permite canonical absolutos. Sin Open Graph ni datos estructurados hasta tener activos aprobados (DEV-07).
 */
export function generateMetadata(): Metadata {
  const site = siteIndexing();
  return {
    title: { default: "jonylif academy", template: "%s · jonylif academy" },
    description: "Academia de inteligencia artificial en español.",
    ...(site.indexing
      ? { metadataBase: new URL(site.origin), robots: { index: true, follow: true } }
      : { robots: { index: false, follow: false } }),
  };
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es" className={fontVariables}>
      <body>
        <a className="skip" href="#main">
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
