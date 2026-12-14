import type { ReactNode } from "react";

/** Sección editorial a ancho completo con contenedor de 1248px. `tone="dark"` cambia los roles de color. */
export function Section({
  tone = "light",
  hero = false,
  id,
  labelledBy,
  className,
  children,
}: {
  tone?: "light" | "dark";
  hero?: boolean;
  id?: string;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const cls = ["section", hero && "hero", tone === "dark" && "dark", className].filter(Boolean).join(" ");
  return (
    <section id={id} aria-labelledby={labelledBy} className={cls}>
      <div className="wrap">{children}</div>
    </section>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="eyebrow">{children}</p>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="note">{children}</p>;
}
