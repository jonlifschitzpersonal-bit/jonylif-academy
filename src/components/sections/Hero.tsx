import type { CSSProperties, ReactNode } from "react";
import { Illustration } from "@/components/art/Illustration";
import type { IllustrationName } from "@/components/art/illustrations";
import { keepShortWords } from "@/content/typography";
import { RevealText, revealLabel, type RevealSegment } from "@/components/motion/RevealText";
import { ButtonLink } from "@/components/ui/Button";

const enterDelay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

type HeroLink = { href: `/${string}`; label: string };

/**
 * Hero editorial: eyebrow, H1 único de la página, texto, CTA y arte.
 * En mobile el texto y los CTA van antes que la ilustración (orden del DOM).
 * El arte es decorativo salvo que se pase `artLabel`; nunca lleva texto esencial.
 * `illustration` usa una ilustración editorial del prototipo; `art`, cualquier otro nodo.
 * `badge` va entre el eyebrow y el H1; `children` (cifras, notas) va después de los CTA.
 * `media` es un bloque propio con su accesibilidad (p. ej. la terminal con sus controles): va sin envoltorio oculto.
 * `framed` es la versión de la portada: centrada, con `media` debajo y dentro de un marco (ADR-0027).
 * Entrada (DEV-19): eyebrow, título, texto, acciones y arte entran escalonados una vez; en reposo, todo visible.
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
  media,
  titleReveal,
  framed = false,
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
  media?: ReactNode;
  /** Título que se escribe letra por letra al cargar (DEV-20). Reemplaza a `title` en pantalla y en el nombre. */
  titleReveal?: RevealSegment[];
  framed?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className={framed ? "section hero frame" : "section hero"} aria-labelledby="hero-title">
      <div className={framed ? "wrap hero-center" : "wrap two"}>
        <div className="stack">
          <p className="eyebrow enter" style={enterDelay(0)}>
            {eyebrow}
          </p>
          {badge ? (
            <p className="badge enter" style={enterDelay(60)}>
              {badge}
            </p>
          ) : null}
          {titleReveal ? (
            <h1 id="hero-title" tabIndex={-1} aria-label={revealLabel(titleReveal)}>
              <RevealText segments={titleReveal} mode="load" />
            </h1>
          ) : (
            <h1 id="hero-title" tabIndex={-1} className="enter" style={enterDelay(90)}>
              {typeof title === "string" ? keepShortWords(title) : title}
            </h1>
          )}
          <p className="hero-lead enter" style={enterDelay(360)}>
            {description}
          </p>
          {primary || secondary ? (
            <div className="actions enter" style={enterDelay(480)}>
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
        {media ? (
          <div className="hero-media enter" style={enterDelay(600)}>
            {media}
          </div>
        ) : null}
        {!media && illustration ? (
          <div className="hero-media enter" style={enterDelay(600)}>
            <Illustration name={illustration} label={artLabel} />
          </div>
        ) : null}
        {!media && !illustration && art ? (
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
