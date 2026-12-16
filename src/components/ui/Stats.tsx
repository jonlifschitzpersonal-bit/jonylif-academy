import type { ReactNode } from "react";

/** Cifras con etiqueta. En el DOM la etiqueta va antes que el valor (dt/dd); el CSS invierte el orden visual. */
export function Stats({ items, label }: { items: readonly { value: string; label: ReactNode }[]; label: string }) {
  return (
    <dl className="stats" aria-label={label}>
      {items.map((s) => (
        <div key={s.value}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}
