import { ButtonLink } from "@/components/ui/Button";
import { ROADMAP_ID } from "@/domain/catalog/library";
import type { ResourceSummary } from "@/server/resources";
import { ResourceCover } from "./ResourceCover";

/** Tarjeta de recurso publicado. Un único enlace (sin enlaces anidados); su texto incluye el título para lectores de pantalla. */
export function ResourceCard({ resource }: { resource: ResourceSummary }) {
  const isRoadmap = resource.id === ROADMAP_ID;
  return (
    <li className="card resource-card">
      <ResourceCover id={resource.id} src={resource.cover} />
      <p className="stage">
        {resource.id} / {resource.levelLabel} / {resource.topic}
      </p>
      <h3>{resource.title}</h3>
      <p className="muted small">{resource.description}</p>
      <ButtonLink href={resource.href} variant="secondary">
        {isRoadmap ? "Conocer la guía" : "Ver recurso"}
        <span className="sr-only"> «{resource.title}»</span>
      </ButtonLink>
    </li>
  );
}
