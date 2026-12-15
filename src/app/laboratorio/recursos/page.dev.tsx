import type { Metadata } from "next";
import { LibraryView } from "@/components/resources/LibraryView";
import { toSummary } from "@/server/resources";
import { LAB_BASE, LAB_RESOURCES } from "./fixtures";

export const metadata: Metadata = { title: "Laboratorio · biblioteca", robots: { index: false, follow: false } };

/** Biblioteca con fixtures ficticios (solo `next dev`). `?vacio=1` muestra el estado «sin recursos». */
export default async function LabLibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const resources = params.vacio === "1" ? [] : LAB_RESOURCES.map((r) => toSummary(r, LAB_BASE));
  return <LibraryView resources={resources} params={params} basePath={LAB_BASE} />;
}
