import Link from "next/link";
import { EditorialSection } from "@/components/sections/EditorialSection";
import { ButtonLink } from "@/components/ui/Button";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { COURSE } from "@/content/academy";
import { ROADMAP_ID, filterResources, hasActiveFilters, parseLibraryParams, topicsOf } from "@/domain/catalog/library";
import type { ResourceSummary } from "@/server/resources";
import { ResourceCard } from "./ResourceCard";
import { ResourceCover } from "./ResourceCover";
import { SearchFilters } from "./SearchFilters";

const count = (n: number) => `${n} ${n === 1 ? "recurso" : "recursos"}`;

/**
 * Biblioteca (DEV-06). Recibe solo resúmenes de recursos publicados. Distingue «no hay recursos»
 * de «no hay coincidencias»; el contador sale del conjunto filtrado.
 */
export function LibraryView({
  resources,
  params,
  basePath,
}: {
  resources: ResourceSummary[];
  params: Record<string, string | string[] | undefined>;
  basePath: `/${string}`;
}) {
  const topics = topicsOf(resources);
  const filters = parseLibraryParams(params, topics);
  const results = filterResources(resources, filters);
  const active = hasActiveFilters(filters);
  const featured = resources.find((r) => r.id === ROADMAP_ID) ?? null;

  return (
    <>
      <div className="wrap">
        <Breadcrumbs items={[{ label: "Inicio", href: "/" }, { label: "Recursos gratuitos" }]} />
      </div>

      <section className="section hero" aria-labelledby="hero-title">
        <div className="wrap stack">
          <p className="eyebrow">Biblioteca / recursos gratuitos</p>
          <h1 id="hero-title" tabIndex={-1}>
            Recursos <em>gratuitos</em>
          </h1>
          <p className="hero-lead">Plantillas, guías y herramientas para llevar tus conocimientos a la práctica.</p>
        </div>
      </section>

      {featured ? (
        <EditorialSection id="empieza-aqui" tone="dark" eyebrow="01 / Empieza aquí" title={featured.title}>
          <div className="two">
            <div className="stack">
              <p>{featured.description}</p>
              <ButtonLink href={featured.href} arrow>
                Conocer la guía
              </ButtonLink>
            </div>
            <ResourceCover id={featured.id} src={featured.cover} />
          </div>
        </EditorialSection>
      ) : null}

      <section className="section" aria-labelledby="biblioteca-titulo" id="biblioteca">
        <div className="wrap stack">
          <h2 id="biblioteca-titulo">Explora la biblioteca</h2>
          {resources.length === 0 ? (
            <div className="note-block">
              <p>Todavía no hay recursos publicados.</p>
              <Link href={COURSE.path} className="text-link">
                Conocer la formación
              </Link>
            </div>
          ) : (
            <>
              {/* La key remonta el formulario al cambiar los filtros: los controles no controlados toman los valores
                  de la URL también en la navegación del lado del cliente (p. ej. «Limpiar filtros»). */}
              <SearchFilters key={JSON.stringify(filters)} action={basePath} filters={filters} topics={topics} />
              <div className="resultrow">
                <p role="status">{active ? `${results.length} de ${count(resources.length)}` : count(results.length)}</p>
                {active ? (
                  <Link href={basePath} className="text-link">
                    Limpiar filtros
                  </Link>
                ) : null}
              </div>
              {results.length > 0 ? (
                <ul className="cards">
                  {results.map((r) => (
                    <ResourceCard key={r.id} resource={r} />
                  ))}
                </ul>
              ) : (
                <div className="note-block">
                  <p>No encontramos recursos con estos filtros. Prueba otra búsqueda o limpia los filtros.</p>
                  <Link href={basePath} className="text-link">
                    Limpiar filtros
                  </Link>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
