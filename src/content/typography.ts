/**
 * Cortes de línea en español (DEV-21): una palabra corta (artículo, preposición, conjunción) no queda al final de la
 * línea separada de la que la sigue. Se une con un espacio de no separación (U+00A0), que se ve igual y que los
 * lectores de pantalla leen como un espacio. Para títulos, preguntas y etiquetas cortas; no para párrafos largos.
 */
const SHORT = /(^|[\s\u00A0])(a|al|de|del|el|la|lo|los|las|un|una|y|o|e|u|en|con|por|para|sin|su|sus|tu|tus|mi|se|que|no|es)[ \t\r\n]+(?=\S)/giu;

export function keepShortWords(text: string): string {
  let prev = "";
  let out = text;
  // Dos palabras cortas seguidas («a la») comparten el espacio del medio: se repite hasta que no cambie.
  while (out !== prev) {
    prev = out;
    out = out.replace(SHORT, (_m, pre: string, word: string) => `${pre}${word}\u00A0`);
  }
  return out;
}

/** ¿Termina en una palabra corta? (para unirla con el texto que sigue, en otro tramo). */
export function endsWithShortWord(text: string): boolean {
  const last = text.trim().split(/\s+/).pop() ?? "";
  return keepShortWords(`${last} x`) !== `${last} x`;
}
