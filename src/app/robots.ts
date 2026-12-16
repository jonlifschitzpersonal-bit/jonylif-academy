import type { MetadataRoute } from "next";
import { robotsRules } from "@/domain/seo";
import { siteIndexing } from "@/server/site";

/** Se genera al pedirlo: la indexación la decide el servidor, no el armado de la release (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

/** robots.txt: bloquea todo mientras la indexación no esté aprobada. No es un control de acceso. */
export default function robots(): MetadataRoute.Robots {
  return robotsRules(siteIndexing());
}
