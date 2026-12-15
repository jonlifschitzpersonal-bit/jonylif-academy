import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { siteIndexing } from "@/server/site";
import { fontVariables } from "@/styles/fonts";
import "./globals.css";

const site = siteIndexing();

/**
 * Sin indexación aprobada: noindex y sin canonical (no hay dominio aprobado). Con indexación, metadataBase
 * permite canonical absolutos. Sin Open Graph ni datos estructurados hasta tener activos aprobados (DEV-07).
 */
export const metadata: Metadata = {
  title: { default: "jonylif academy", template: "%s · jonylif academy" },
  description: "Academia de inteligencia artificial en español.",
  ...(site.indexing
    ? { metadataBase: new URL(site.origin), robots: { index: true, follow: true } }
    : { robots: { index: false, follow: false } }),
};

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
