import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ResourceDetailView } from "@/components/resources/ResourceDetailView";
import { publicCatalog } from "@/content/public-catalog";
import { detailResources, relatedOf } from "@/domain/catalog/library";
import { DOWNLOAD_ERROR_PARAM, downloadsReady } from "@/server/downloads/http";
import { parseServerEnv } from "@/server/env";
import { coverSrc, toSummary } from "@/server/resources";
import { canonical } from "@/server/site";
import { TrackView } from "@/components/analytics/TrackView";

const BASE = "/recursos";

/**
 * La ficha de un recurso publicado se arma al pedirla (DEV-17, ADR-0022): `canonical` y la descarga salen de la
 * configuración del servidor, no de la del armado de la release (cierra el límite de las fichas anotado en DEV-16/D3).
 * Lo hace `connection()` en la ficha y no `dynamic = "force-dynamic"`: esa opción alcanza también al 404 del segmento.
 *
 * Solo los slugs publicados llegan a armarse. Cualquier otro es el 404 armado de antemano, sin render: además de
 * no ejecutar nada por un slug inventado, evita que WebKit se cuelgue al salir de un 404 armado al pedirlo con el
 * fundido entre páginas (defecto D1 de DEV-17, ver el informe). La prueba de build lo controla.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return detailResources(publicCatalog.resources).map((r) => ({ slug: r.slug }));
}

function findResource(slug: string) {
  return detailResources(publicCatalog.resources).find((r) => r.slug === slug) ?? null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resource = findResource((await params).slug);
  if (resource) await connection();
  return resource
    ? { title: resource.title, description: resource.description, ...canonical(`/recursos/${resource.slug}`) }
    : {};
}

/** Descarga ofrecida solo si este servidor la tiene abierta y los archivos aprobados están en su carpeta privada. */
async function downloadable(resource: Parameters<typeof downloadsReady>[1]): Promise<boolean> {
  try {
    return await downloadsReady(parseServerEnv(process.env), resource);
  } catch {
    return false;
  }
}

export default async function FichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resource = findResource((await params).slug);
  if (!resource) notFound();
  await connection();
  const downloadError = (await searchParams)[DOWNLOAD_ERROR_PARAM] === "error";
  return (
    <>
      <TrackView name="resource_view" page="resource_detail" resource={{ id: resource.id, version: resource.version }} />
      <ResourceDetailView
        resource={resource}
        cover={coverSrc(resource.cover)}
        related={relatedOf(resource, publicCatalog.resources).map((r) => toSummary(r, BASE))}
        basePath={BASE}
        downloadsAvailable={await downloadable(resource)}
        downloadError={downloadError}
        trackDownloads
      />
    </>
  );
}
