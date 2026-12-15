import { LEVELS, LEVEL_LABELS, MAX_QUERY_LENGTH, type LibraryFilters } from "@/domain/catalog/library";
import { AutoSubmit } from "./AutoSubmit";

/**
 * Búsqueda y filtros como formulario GET: el estado vive en la URL (?q, ?tema, ?nivel), así que
 * funciona sin JavaScript, se puede compartir y «atrás» conserva los filtros.
 */
export function SearchFilters({
  action,
  filters,
  topics,
}: {
  action: `/${string}`;
  filters: LibraryFilters;
  topics: string[];
}) {
  return (
    <form method="get" action={action} role="search" aria-label="Buscar recursos" className="filters" id="filtros">
      <label>
        Buscar
        <input type="search" name="q" defaultValue={filters.q} maxLength={MAX_QUERY_LENGTH} autoComplete="off" />
      </label>
      <label>
        Temática
        <select name="tema" defaultValue={filters.topic ?? ""}>
          <option value="">Todas</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label>
        Nivel
        <select name="nivel" defaultValue={filters.level ?? ""}>
          <option value="">Todos</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABELS[l]}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" className="btn">
        Buscar
      </button>
      <AutoSubmit formId="filtros" />
    </form>
  );
}
