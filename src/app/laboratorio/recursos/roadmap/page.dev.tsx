import type { Metadata } from "next";
import { RoadmapView } from "@/components/resources/RoadmapView";
import { LAB_BASE, LAB_RESOURCES } from "../fixtures";

export const metadata: Metadata = { title: "Laboratorio · roadmap", robots: { index: false, follow: false } };

/** Página especial del roadmap con un R00 ficticio (solo `next dev`). */
export default function LabRoadmapPage() {
  const roadmap = LAB_RESOURCES.find((r) => r.id === "R00")!;
  return <RoadmapView resource={roadmap} cover={null} basePath={LAB_BASE} />;
}
