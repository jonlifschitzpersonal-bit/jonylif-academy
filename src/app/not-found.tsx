import { ButtonLink } from "@/components/ui/Button";
import { COURSE } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";

/**
 * 404 real (status HTTP 404, también para slugs de borradores). Solo ofrece destinos publicados:
 * los recursos aparecen como alternativa únicamente si hay alguno aprobado.
 */
export default function NotFound() {
  const hasResources = publicCatalog.resources.length > 0;
  return (
    <section className="section hero" aria-labelledby="nf-title">
      <div className="wrap stack">
        <p className="eyebrow">Error 404</p>
        <h1 id="nf-title">No encontramos esa página.</h1>
        <p className="muted">Puede que el enlace esté incompleto o que la página todavía no esté disponible.</p>
        <div className="actions">
          <ButtonLink href="/">Volver al inicio</ButtonLink>
          <ButtonLink href={COURSE.path} variant="secondary">
            Conocer la formación
          </ButtonLink>
          {hasResources ? (
            <ButtonLink href="/recursos" variant="secondary">
              Explorar recursos
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}
