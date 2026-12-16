import type { ReactNode } from "react";
import { ViewTransition } from "react";

/**
 * Cambio de página (DEV-19, ADR-0019): fundido corto entre páginas con View Transitions de React.
 * El template se vuelve a montar en cada navegación (el layout no), así que acá se disparan la salida y la entrada.
 * Navegadores sin soporte cambian de página como siempre; con «reducir movimiento», base.css anula el fundido.
 */
export default function Template({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter="pagina" exit="pagina" default="none">
      <div className="page">{children}</div>
    </ViewTransition>
  );
}
