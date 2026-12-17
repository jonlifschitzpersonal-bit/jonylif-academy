import { publicCatalog } from "@/content/public-catalog";
import { handleResourceDownload } from "@/server/downloads/http";
import { parseServerEnv } from "@/server/env";

/** Descarga directa de kits libres (DEV-17, ADR-0022): solo archivos aprobados y verificados. Ver handleResourceDownload. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; version: string; file: string }> },
): Promise<Response> {
  return handleResourceDownload(request, await params, {
    env: () => parseServerEnv(process.env),
    catalog: publicCatalog,
    log: (event, detail) => console.warn(JSON.stringify({ event, ...detail })),
  });
}
