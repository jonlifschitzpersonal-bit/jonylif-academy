import { existsSync } from "node:fs";
import { join } from "node:path";
import { levelLabel, resourceHref } from "@/domain/catalog/library";
import type { PublicResource } from "@/domain/catalog/schema";

/** Datos que necesita una tarjeta. Se arma en el servidor: el cliente nunca recibe el recurso completo. */
export type ResourceSummary = {
  id: string;
  slug: string;
  title: string;
  description: string;
  topic: string;
  level: string;
  levelLabel: string;
  href: `/${string}`;
  cover: string | null;
};

/**
 * Portada solo si el archivo existe en public/: si la proyección la declara pero el activo aprobado
 * todavía no está copiado, se muestra el marcador neutro en vez de una imagen rota.
 */
export function coverSrc(cover: string | null): string | null {
  if (!cover) return null;
  return existsSync(join(process.cwd(), "public", cover)) ? cover : null;
}

export function toSummary(r: PublicResource, basePath: string): ResourceSummary {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    topic: r.topic,
    level: r.level,
    levelLabel: levelLabel(r.level),
    href: resourceHref(r, basePath),
    cover: coverSrc(r.cover),
  };
}
