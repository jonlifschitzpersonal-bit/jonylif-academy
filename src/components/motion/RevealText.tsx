import { type CSSProperties, Fragment } from "react";
import { endsWithShortWord } from "@/content/typography";

/** Un tramo de texto; `accent` va en <em> y termina en el color de acento, como en los títulos de la marca. */
export type RevealSegment = {
  text: string;
  accent?: boolean;
  /** Empieza en una línea nueva en todos los anchos (a diferencia de `\n`, que se ignora en pantallas angostas). */
  breakBefore?: boolean;
};

type Vars = CSSProperties & Record<`--${string}`, string | number>;

/** Texto plano de los tramos (para aria-label o para el texto de lectores de pantalla). */
export function revealLabel(segments: RevealSegment[]) {
  return segments
    .map((s) => (s.breakBefore ? ` ${s.text}` : s.text))
    .join("")
    .replaceAll("\n", " ");
}

/**
 * Texto que se revela letra por letra (DEV-20, ADR-0020).
 * - `mode="load"`: con CSS al cargar, cada letra con su retraso.
 * - `mode="scroll"`: lo maneja HomeScroll según el scroll.
 * Accesibilidad: la versión partida en letras va oculta, porque algunos lectores leen letra por letra los spans
 * sueltos. El texto entero lo da quien la usa: `aria-label` en un título, o `srOnly` para un párrafo.
 * Sin JS o con «reducir movimiento», las letras se ven completas: el estado en reposo es el final.
 * Las palabras van en spans `nowrap` (en línea, no inline-block), así la línea nunca se corta a mitad de palabra. `\n` es un salto de línea que
 * en pantallas angostas se oculta (clase `reveal-br`), y le sigue un espacio para que las palabras no se peguen.
 */
export function RevealText({
  segments,
  mode,
  srOnly = false,
  keepShortWords = false,
}: {
  segments: RevealSegment[];
  mode: "load" | "scroll";
  srOnly?: boolean;
  /** Une las palabras cortas con la siguiente (sin corte de línea entre ellas), también entre tramos. */
  keepShortWords?: boolean;
}) {
  let i = 0;
  const chars = (word: string) =>
    [...word].map((ch, ci) => (
      <span key={ci} className="reveal-char" style={{ "--ci": i++ } as Vars}>
        {ch}
      </span>
    ));
  return (
    <>
      {srOnly ? <span className="sr-only">{revealLabel(segments)}</span> : null}
      <span className="reveal" data-reveal={mode} aria-hidden="true">
        {segments.map((seg, si) => [
          seg.breakBefore ? <br key={`${si}-br`} /> : null,
          ...seg.text.split(/(\n| )/).map((word, wi, words) => {
            const key = `${si}-${wi}`;
            // Espacio después de una palabra corta: sin corte (U+00A0), aunque la palabra siguiente esté en otro tramo.
            if (word === " " && keepShortWords && wi > 0 && endsWithShortWord(words[wi - 1] ?? "")) return "\u00A0";
            if (word === "\n")
              return (
                <Fragment key={key}>
                  <br className="reveal-br" />{" "}
                </Fragment>
              );
            if (word === " " || word === "") return word;
            return seg.accent ? (
              <em key={key} className="reveal-word">
                {chars(word)}
              </em>
            ) : (
              <span key={key} className="reveal-word">
                {chars(word)}
              </span>
            );
          }),
        ])}
      </span>
    </>
  );
}
