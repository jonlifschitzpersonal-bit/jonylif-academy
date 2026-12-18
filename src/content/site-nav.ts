import { LEGAL_TEXTS } from "./legal";
import { publicCatalog } from "./public-catalog";

/** La biblioteca solo tiene destino con algún recurso aprobado; sin ninguno, `/recursos` es 404. */
const HAS_RESOURCES = publicCatalog.resources.length > 0;

/**
 * Navegación del sitio. Regla del handoff: ocultar la navegación y los CTA que no tienen destino operativo.
 * Un ítem solo se muestra cuando su ruta existe y su gate lo permite; se activa en el ticket que la implementa.
 */
export type NavItem = {
  href: `/${string}`;
  label: string;
  /** Ticket o gate que habilita el ítem. Solo documenta; no se renderiza. */
  enabledBy: string;
  enabled: boolean;
  kind?: "link" | "cta";
};

export const PRIMARY_NAV: readonly NavItem[] = [
  { href: "/curso/claude-code", label: "Formación", enabledBy: "DEV-05", enabled: true },
  { href: "/recursos", label: "Recursos gratuitos", enabledBy: "DEV-06 + recursos aprobados", enabled: HAS_RESOURCES },
  // Ancla de la sección del instructor en el inicio. Con monograma provisional hasta el retrato (gate Visual).
  { href: "/#sobre-mi", label: "Sobre mí", enabledBy: "DEV-05", enabled: true },
  {
    href: "/curso/claude-code/lista-de-espera",
    label: "Lista de espera",
    enabledBy: "DEV-09 + gate Captación",
    enabled: false,
    kind: "cta",
  },
];

export const FOOTER_NAV: readonly NavItem[] = [
  { href: "/curso/claude-code", label: "Formación", enabledBy: "DEV-05", enabled: true },
  { href: "/recursos", label: "Recursos", enabledBy: "DEV-06 + recursos aprobados", enabled: HAS_RESOURCES },
  { href: "/ayuda", label: "Ayuda", enabledBy: "DEV-07", enabled: true },
  { href: "/privacidad", label: "Privacidad", enabledBy: "DEV-07 + gate Legal", enabled: LEGAL_TEXTS.privacidad !== null },
  { href: "/terminos", label: "Términos", enabledBy: "DEV-07 + gate Legal", enabled: LEGAL_TEXTS.terminos !== null },
];

export function enabledItems(items: readonly NavItem[]): NavItem[] {
  return items.filter((i) => i.enabled);
}
