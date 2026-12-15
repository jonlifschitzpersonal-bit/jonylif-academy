import type { MetadataRoute } from "next";
import { approvedLegalSlugs } from "@/content/legal";
import { publicCatalog } from "@/content/public-catalog";
import { indexableRoutes, sitemapUrls } from "@/domain/seo";
import { siteIndexing } from "@/server/site";

/** sitemap.xml: solo URLs canónicas aprobadas; vacío mientras no haya indexación ni dominio aprobados. */
export default function sitemap(): MetadataRoute.Sitemap {
  const routes = indexableRoutes(publicCatalog.resources, approvedLegalSlugs());
  return sitemapUrls(siteIndexing(), routes).map((url) => ({ url }));
}
