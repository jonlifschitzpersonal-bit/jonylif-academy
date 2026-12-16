/** Cifras previstas con etiqueta. En el DOM la etiqueta va antes que el valor (dt/dd); el CSS invierte el orden visual. */
export function Stats({ items, label }: { items: readonly { value: string; label: string }[]; label: string }) {
  return (
    <dl className="stats" aria-label={label}>
      {items.map((s) => (
        <div key={s.label}>
          <dt>{s.label}</dt>
          <dd>{s.value}</dd>
        </div>
      ))}
    </dl>
  );
}
