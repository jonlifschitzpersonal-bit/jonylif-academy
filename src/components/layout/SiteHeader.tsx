import Image from "next/image";
import Link from "next/link";
import { PRIMARY_NAV, enabledItems, type NavItem } from "@/content/site-nav";
import { HeaderFloat } from "./HeaderFloat";
import { HeaderNav } from "./HeaderNav";

/** Header: logo a inicio + navegación solo con destinos operativos. */
export function SiteHeader({ items = enabledItems(PRIMARY_NAV) }: { items?: NavItem[] }) {
  return (
    <header className="site-header">
      <HeaderFloat />
      <div className="navrow">
        <Link href="/" className="logo" aria-label="jonylif academy, inicio">
          <Image src="/brand/logo-horizontal-claro.svg" alt="" width={297} height={80} priority unoptimized />
        </Link>
        <HeaderNav items={items} />
      </div>
    </header>
  );
}
