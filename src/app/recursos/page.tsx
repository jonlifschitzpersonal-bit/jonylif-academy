import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LibraryView } from "@/components/resources/LibraryView";
import { publicCatalog } from "@/content/public-catalog";
import { toSummary } from "@/server/resources";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

/** Se arma al pedirla: `robots` y `canonical` salen de la configuración del servidor (DEV-16, defecto D3). */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recursos gratuitos",
  description: "Plantillas, guías y herramientas para llevar tus conocimientos de IA a la práctica.",
  ...canonical("/recursos"),
};

const BASE = "/recursos";

/**
 * Biblioteca pública. Sin recursos aprobados no hay destino operativo: responde 404 real
 * (no una página de preparación) y el enlace sigue oculto en la navegación.
 */
export default async function RecursosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (publicCatalog.resources.length === 0) notFound();
  const params = await searchParams;
  return (
    <>
      <TrackView name="resource_list_view" page="resource_list" />
      <LibraryView resources={publicCatalog.resources.map((r) => toSummary(r, BASE))} params={params} basePath={BASE} />
    </>
  );
}
