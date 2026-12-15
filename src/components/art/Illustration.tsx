import { ILLUSTRATIONS, type IllustrationName } from "./illustrations";

/**
 * Ilustración editorial del prototipo. El SVG es contenido estático propio (ver illustrations.ts), por eso se
 * inserta como HTML. Con `label` se anuncia como imagen; sin `label` es decorativa y queda oculta.
 */
export function Illustration({
  name,
  label,
  framed = false,
}: {
  name: IllustrationName;
  label?: string | undefined;
  framed?: boolean;
}) {
  const className = framed ? "art art-framed" : "art";
  const html = { __html: ILLUSTRATIONS[name] };
  return label ? (
    <div className={className} role="img" aria-label={label} dangerouslySetInnerHTML={html} />
  ) : (
    <div className={className} aria-hidden="true" dangerouslySetInnerHTML={html} />
  );
}
