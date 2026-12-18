import Link from "next/link";
import type { ReactNode } from "react";

/** Enlace de texto subrayado. `href` interno y no vacío por tipo. */
export function TextLink({
  href,
  children,
}: {
  href: `/${string}` | `#${string}`;
  children: ReactNode;
}) {
  return (
    <Link href={href} className="text-link">
      {children}
    </Link>
  );
}
