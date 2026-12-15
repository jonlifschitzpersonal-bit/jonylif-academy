import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { IntentForm } from "@/components/flow/IntentForm";
import { RoadmapView } from "@/components/resources/RoadmapView";
import { publicCatalog } from "@/content/public-catalog";
import { ROADMAP_ID } from "@/domain/catalog/library";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { captureOpen } from "@/server/capture";
import { privacyHref } from "@/server/privacy";
import { coverSrc } from "@/server/resources";
import { canonical } from "@/server/site";

const roadmap = publicCatalog.resources.find((r) => r.id === ROADMAP_ID) ?? null;

export const metadata: Metadata = roadmap
  ? { title: roadmap.title, description: roadmap.description, ...canonical("/recursos/roadmap") }
  : {};

/**
 * Roadmap (R00). Mientras R00 no esté aprobado, 404 real: sin detalles, portada, mapa ni formulario.
 * El formulario (DEV-09, vista registro-roadmap) aparece solo si su captación está abierta en esta petición.
 */
export default async function RoadmapPage() {
  if (!roadmap) notFound();
  await connection();
  const requestForm = captureOpen("roadmap_delivery") ? (
    <IntentForm purpose="roadmap_delivery" noticeVersion={CAPTURE_NOTICE_VERSION} privacyHref={privacyHref()} headingLevel="h3" />
  ) : undefined;
  return <RoadmapView resource={roadmap} cover={coverSrc(roadmap.cover)} basePath="/recursos" requestForm={requestForm} />;
}
