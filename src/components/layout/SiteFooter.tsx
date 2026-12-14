import Link from "next/link";
import { FOOTER_NAV, enabledItems, type NavItem } from "@/content/site-nav";

/** Footer: solo enlaces con destino real. Contacto y legales se agregan cuando estén aprobados (gate Legal). */
export function SiteFooter({ items = enabledItems(FOOTER_NAV) }: { items?: NavItem[] }) {
  return (
    <footer className="site-footer">
      <div className="wrap foot">
        <p>
          <b>jonylif academy</b>
        </p>
        {items.length > 0 ? (
          <nav aria-label="Pie">
            <ul>
              {items.map((item) => (
                <li key={item.href}>
                  <Link href={item.href}>{item.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </footer>
  );
}
