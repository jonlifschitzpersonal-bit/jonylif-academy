import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoadmapView } from "@/components/resources/RoadmapView";
import { publicCatalog } from "@/content/public-catalog";
import { ROADMAP_ID } from "@/domain/catalog/library";
import { coverSrc } from "@/server/resources";

const roadmap = publicCatalog.resources.find((r) => r.id === ROADMAP_ID) ?? null;

export const metadata: Metadata = roadmap ? { title: roadmap.title, description: roadmap.description } : {};

/** Roadmap (R00). Mientras R00 no esté aprobado, 404 real: sin detalles, portada, mapa ni formulario. */
export default function RoadmapPage() {
  if (!roadmap) notFound();
  return <RoadmapView resource={roadmap} cover={coverSrc(roadmap.cover)} basePath="/recursos" />;
}
