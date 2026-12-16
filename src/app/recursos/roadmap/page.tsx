import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { IntentForm } from "@/components/flow/IntentForm";
import { RecoveryForm } from "@/components/flow/RecoveryForm";
import { RoadmapView } from "@/components/resources/RoadmapView";
import { publicCatalog } from "@/content/public-catalog";
import { ROADMAP_ID } from "@/domain/catalog/library";
import { CAPTURE_NOTICE_VERSION } from "@/content/capture";
import { captureOpen, marketingOpen } from "@/server/capture";
import { privacyHref } from "@/server/privacy";
import { coverSrc } from "@/server/resources";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

const roadmap = publicCatalog.resources.find((r) => r.id === ROADMAP_ID) ?? null;

/** Se arma al pedirla: `robots` y `canonical` salen de la configuración del servidor (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = roadmap
  ? { title: roadmap.title, description: roadmap.description, ...canonical("/recursos/roadmap") }
  : {};

/**
 * Roadmap (R00). Mientras R00 no esté aprobado, 404 real: sin detalles, portada, mapa ni formulario.
 * El formulario (DEV-09, vista registro-roadmap) aparece solo si su captación está abierta en esta petición;
 * con `?recuperar=1`, en su lugar va «Solicitar otro enlace» (DEV-10, vista recuperar-roadmap).
 */
export default async function RoadmapPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!roadmap) notFound();
  await connection();
  const { recuperar } = await searchParams;
  const open = captureOpen("roadmap_delivery");
  const requestForm = !open ? undefined : recuperar !== undefined ? (
    <RecoveryForm purpose="roadmap_delivery" headingLevel="h3" />
  ) : (
    <IntentForm
      purpose="roadmap_delivery"
      noticeVersion={CAPTURE_NOTICE_VERSION}
      privacyHref={privacyHref()}
      headingLevel="h3"
      marketingOptIn={marketingOpen()}
    />
  );
  return (
    <>
      <TrackView name="roadmap_view" page="roadmap" resource={{ id: roadmap.id, version: roadmap.version }} />
      <RoadmapView resource={roadmap} cover={coverSrc(roadmap.cover)} basePath="/recursos" requestForm={requestForm} />
    </>
  );
}
