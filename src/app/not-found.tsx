import { ButtonLink } from "@/components/ui/Button";
import { COURSE } from "@/content/academy";
import { publicCatalog } from "@/content/public-catalog";

/**
 * 404 real (status HTTP 404, también para slugs de borradores). Solo ofrece destinos publicados:
 * los recursos aparecen como alternativa únicamente si hay alguno aprobado.
 *
 * Sus botones navegan con una carga completa (`fullReload`), sin el fundido entre páginas (defecto D1 de DEV-17).
 * Un 404 armado al pedirlo (p. ej. `/recursos` sin recursos) llega como documento de error de Next y se arma en el
 * navegador. Al salir de él con un botón del propio 404 y el fundido, WebKit se cuelga. El 404 armado de antemano
 * ya navegaba con carga completa, así que los dos quedan iguales. El encabezado y el pie no cambian.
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
          <ButtonLink href="/" fullReload>
            Volver al inicio
          </ButtonLink>
          <ButtonLink href={COURSE.path} variant="secondary" fullReload>
            Conocer la formación
          </ButtonLink>
          {hasResources ? (
            <ButtonLink href="/recursos" variant="secondary" fullReload>
              Explorar recursos
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </section>
  );
}
