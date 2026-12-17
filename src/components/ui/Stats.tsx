import type { ReactNode } from "react";
import { keepShortWords } from "@/content/typography";

/**
 * Cifras con etiqueta. En el DOM la etiqueta va antes que el valor (dt/dd); el CSS invierte el orden visual.
 * `count` (DEV-22, ADR-0024): la cifra puede subir una vez al entrar en pantalla. El valor final está siempre en el
 * DOM para lectores de pantalla; la copia que cuenta va oculta (aria-hidden) y en reposo muestra el valor final.
 */
export function Stats({ items, label, count = false }: { items: readonly { value: string; label: ReactNode }[]; label: string; count?: boolean }) {
  return (
    <dl className="stats" aria-label={label}>
      {items.map((s) => (
        <div key={s.value}>
          <dt>{typeof s.label === "string" ? keepShortWords(s.label) : s.label}</dt>
          {count ? (
            <dd>
              <span className="sr-only">{s.value}</span>
              <span aria-hidden="true" data-count={s.value}>
                {s.value}
              </span>
            </dd>
          ) : (
            <dd>{s.value}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}
