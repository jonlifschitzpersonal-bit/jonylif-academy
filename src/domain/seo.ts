import { detailResources, resourceHref, ROADMAP_ID } from "@/domain/catalog/library";
import type { PublicResource } from "@/domain/catalog/schema";

/**
 * Rutas indexables (DEV-07): solo páginas públicas, operativas y aprobadas. Sin estados de flujo,
 * filtros, laboratorio ni borradores. Las legales entran solo con texto aprobado.
 */
export function indexableRoutes(resources: readonly PublicResource[], approvedLegal: readonly string[]): `/${string}`[] {
  const routes: `/${string}`[] = ["/", "/curso/claude-code", "/ayuda"];
  if (resources.length > 0) {
    routes.push("/recursos");
    const roadmap = resources.find((r) => r.id === ROADMAP_ID);
    if (roadmap) routes.push(resourceHref(roadmap, "/recursos"));
    for (const r of detailResources(resources)) routes.push(resourceHref(r, "/recursos"));
  }
  for (const slug of approvedLegal) routes.push(`/${slug}`);
  return routes;
}

export type SiteIndexing = { indexing: boolean; origin: string };

/** Entradas del sitemap: vacío mientras la indexación no esté aprobada (no hay dominio canónico). */
export function sitemapUrls(site: SiteIndexing, routes: readonly `/${string}`[]): string[] {
  if (!site.indexing) return [];
  return routes.map((r) => new URL(r, site.origin).toString());
}

export function robotsRules(site: SiteIndexing) {
  return site.indexing
    ? { rules: [{ userAgent: "*", allow: "/" }], sitemap: new URL("/sitemap.xml", site.origin).toString() }
    : { rules: [{ userAgent: "*", disallow: "/" }] };
}
