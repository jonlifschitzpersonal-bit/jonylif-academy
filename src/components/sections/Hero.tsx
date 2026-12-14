import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/Button";

type HeroLink = { href: `/${string}`; label: string };

/**
 * Hero editorial: eyebrow, H1 único de la página, texto, CTA y arte.
 * En mobile el texto y los CTA van antes que la ilustración (orden del DOM).
 * El arte es decorativo salvo que se pase `artLabel`; nunca lleva texto esencial.
 */
export function Hero({
  eyebrow,
  title,
  description,
  primary,
  secondary,
  art,
  artLabel,
}: {
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  primary?: HeroLink;
  secondary?: HeroLink;
  art?: ReactNode;
  artLabel?: string;
}) {
  return (
    <section className="section hero" aria-labelledby="hero-title">
      <div className="wrap two">
        <div className="stack">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="hero-title" tabIndex={-1}>
            {title}
          </h1>
          <p className="hero-lead">{description}</p>
          {primary || secondary ? (
            <div className="actions">
              {primary ? (
                <ButtonLink href={primary.href} arrow>
                  {primary.label}
                </ButtonLink>
              ) : null}
              {secondary ? (
                <ButtonLink href={secondary.href} variant="secondary">
                  {secondary.label}
                </ButtonLink>
              ) : null}
            </div>
          ) : null}
        </div>
        {art ? (
          artLabel ? (
            <div className="art" role="img" aria-label={artLabel}>
              {art}
            </div>
          ) : (
            <div className="art" aria-hidden="true">
              {art}
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}
