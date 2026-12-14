import { ButtonLink } from "@/components/ui/Button";

/** 404 real (status HTTP 404). Solo ofrece destinos existentes; las alternativas publicadas se suman en DEV-07. */
export default function NotFound() {
  return (
    <section className="section hero" aria-labelledby="nf-title">
      <div className="wrap stack">
        <p className="eyebrow">Error 404</p>
        <h1 id="nf-title">No encontramos esta página</h1>
        <p className="muted">Puede que el enlace esté incompleto o que la página ya no exista.</p>
        <div className="actions">
          <ButtonLink href="/">Volver al inicio</ButtonLink>
        </div>
      </div>
    </section>
  );
}
