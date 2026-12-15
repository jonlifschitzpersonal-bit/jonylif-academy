import type { MetadataRoute } from "next";
import { robotsRules } from "@/domain/seo";
import { siteIndexing } from "@/server/site";

/** robots.txt: bloquea todo mientras la indexación no esté aprobada. No es un control de acceso. */
export default function robots(): MetadataRoute.Robots {
  return robotsRules(siteIndexing());
}
