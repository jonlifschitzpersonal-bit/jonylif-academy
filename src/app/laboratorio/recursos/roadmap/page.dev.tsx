import type { Metadata } from "next";
import { RoadmapView } from "@/components/resources/RoadmapView";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { LabRoadmapForm } from "../../flujos/lab-flows";
import { LAB_BASE, LAB_RESOURCES } from "../fixtures";

export const metadata: Metadata = { title: "Laboratorio · roadmap", robots: { index: false, follow: false } };

/**
 * Página especial del roadmap con un R00 ficticio (solo `next dev`). `?formulario=1` muestra el formulario de
 * solicitud (DEV-09) con transporte simulado; sin él, el panel informativo de captación cerrada.
 */
export default async function LabRoadmapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const roadmap = LAB_RESOURCES.find((r) => r.id === "R00")!;
  const withForm = (await searchParams).formulario === "1";
  return (
    <RoadmapView
      resource={roadmap}
      cover={null}
      basePath={LAB_BASE}
      requestForm={withForm ? <LabRoadmapForm noticeVersion={CAPTURE_NOTICE_VERSION} /> : undefined}
    />
  );
}
