import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResourceDetailView } from "@/components/resources/ResourceDetailView";
import { detailResources, relatedOf } from "@/domain/catalog/library";
import { coverSrc, toSummary } from "@/server/resources";
import { LAB_BASE, LAB_RESOURCES } from "../fixtures";

export const metadata: Metadata = { title: "Laboratorio · ficha", robots: { index: false, follow: false } };

/**
 * Ficha con fixtures ficticios. `?descargas=1` simula archivos disponibles (los enlaces no sirven nada) y
 * `?descarga=error` el aviso de descarga fallida (DEV-17).
 */
export default async function LabDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const resource = detailResources(LAB_RESOURCES).find((r) => r.slug === slug);
  if (!resource) notFound();
  const sp = await searchParams;
  return (
    <ResourceDetailView
      resource={resource}
      cover={coverSrc(resource.cover)}
      related={relatedOf(resource, LAB_RESOURCES).map((r) => toSummary(r, LAB_BASE))}
      basePath={LAB_BASE}
      downloadsAvailable={sp.descargas === "1"}
      downloadError={sp.descarga === "error"}
    />
  );
}
