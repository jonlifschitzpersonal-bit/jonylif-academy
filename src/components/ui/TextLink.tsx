import Link from "next/link";
import type { ReactNode } from "react";

/** Enlace de texto subrayado. `href` interno y no vacío por tipo; tono claro u oscuro. */
export function TextLink({
  href,
  tone = "light",
  children,
}: {
  href: `/${string}` | `#${string}`;
  tone?: "light" | "dark";
  children: ReactNode;
}) {
  return (
    <Link href={href} className={tone === "dark" ? "text-link text-link-dark" : "text-link"}>
      {children}
    </Link>
  );
}
