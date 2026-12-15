import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResourceDetailView } from "@/components/resources/ResourceDetailView";
import { DOWNLOADS_AVAILABLE } from "@/content/delivery";
import { publicCatalog } from "@/content/public-catalog";
import { detailResources, relatedOf } from "@/domain/catalog/library";
import { coverSrc, toSummary } from "@/server/resources";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

const BASE = "/recursos";

/** Solo se generan las fichas de recursos publicados; cualquier otro slug es 404 real (sin render dinámico). */
export const dynamicParams = false;

export function generateStaticParams() {
  return detailResources(publicCatalog.resources).map((r) => ({ slug: r.slug }));
}

function findResource(slug: string) {
  return detailResources(publicCatalog.resources).find((r) => r.slug === slug) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resource = findResource((await params).slug);
  return resource
    ? { title: resource.title, description: resource.description, ...canonical(`/recursos/${resource.slug}`) }
    : {};
}

export default async function FichaPage({ params }: { params: Promise<{ slug: string }> }) {
  const resource = findResource((await params).slug);
  if (!resource) notFound();
  return (
    <>
      <TrackView name="resource_view" page="resource_detail" resource={{ id: resource.id, version: resource.version }} />
      <ResourceDetailView
      resource={resource}
      cover={coverSrc(resource.cover)}
      related={relatedOf(resource, publicCatalog.resources).map((r) => toSummary(r, BASE))}
      basePath={BASE}
      downloadsAvailable={DOWNLOADS_AVAILABLE}
        trackDownloads
      />
    </>
  );
}
