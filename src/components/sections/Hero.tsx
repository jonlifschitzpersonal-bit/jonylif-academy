import type { ReactNode } from "react";
import { Illustration } from "@/components/art/Illustration";
import type { IllustrationName } from "@/components/art/illustrations";
import { ButtonLink } from "@/components/ui/Button";

type HeroLink = { href: `/${string}`; label: string };

/**
 * Hero editorial: eyebrow, H1 único de la página, texto, CTA y arte.
 * En mobile el texto y los CTA van antes que la ilustración (orden del DOM).
 * El arte es decorativo salvo que se pase `artLabel`; nunca lleva texto esencial.
 * `illustration` usa una ilustración editorial del prototipo; `art`, cualquier otro nodo.
 * `badge` va entre el eyebrow y el H1; `children` (cifras, notas) va después de los CTA.
 */
export function Hero({
  eyebrow,
  title,
  description,
  primary,
  secondary,
  art,
  artLabel,
  illustration,
  badge,
  children,
}: {
  eyebrow: string;
  title: ReactNode;
  description: ReactNode;
  primary?: HeroLink;
  secondary?: HeroLink;
  art?: ReactNode;
  artLabel?: string;
  illustration?: IllustrationName;
  badge?: string;
  children?: ReactNode;
}) {
  return (
    <section className="section hero" aria-labelledby="hero-title">
      <div className="wrap two">
        <div className="stack">
          <p className="eyebrow">{eyebrow}</p>
          {badge ? <p className="badge">{badge}</p> : null}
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
          {children}
        </div>
        {illustration ? <Illustration name={illustration} label={artLabel} /> : null}
        {!illustration && art ? (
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
