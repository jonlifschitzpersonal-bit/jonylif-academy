import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "dark";

type Common = {
  variant?: ButtonVariant;
  /** Flecha decorativa ↗ (oculta a lectores de pantalla). */
  arrow?: boolean;
  block?: boolean;
  children: ReactNode;
};

function classes(variant: ButtonVariant, block: boolean | undefined, extra?: string) {
  return ["btn", variant !== "primary" && `btn-${variant}`, block && "btn-block", extra].filter(Boolean).join(" ");
}

function Content({ children, arrow }: { children: ReactNode; arrow?: boolean | undefined }) {
  return (
    <>
      {children}
      {arrow ? (
        <span className="btn-icon" aria-hidden="true">
          ↗
        </span>
      ) : null}
    </>
  );
}

/** Navegación con aspecto de botón: siempre un enlace real (contrato Button: "enlace si navega"). */
export function ButtonLink({
  href,
  variant = "primary",
  arrow,
  block,
  children,
  className,
  fullReload = false,
}: Common & {
  href: `/${string}`;
  className?: string;
  /**
   * Navegar con una carga completa en vez de la del router (sin fundido entre páginas). Solo para el 404: ver
   * not-found.tsx (defecto D1 de DEV-17).
   */
  fullReload?: boolean;
}) {
  const content = <Content arrow={arrow}>{children}</Content>;
  return fullReload ? (
    <a href={href} className={classes(variant, block, className)}>
      {content}
    </a>
  ) : (
    <Link href={href} className={classes(variant, block, className)}>
      {content}
    </Link>
  );
}

type ButtonProps = Common &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className"> & {
    /** Durante la carga el botón queda deshabilitado para evitar el doble envío. */
    loading?: boolean;
    loadingLabel?: string;
    className?: string;
  };

/** Acción (envío, toggle). Para navegar usar ButtonLink. */
export function Button({
  variant = "primary",
  arrow,
  block,
  loading = false,
  loadingLabel = "Procesando…",
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={classes(variant, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      <Content arrow={arrow && !loading}>{loading ? loadingLabel : children}</Content>
    </button>
  );
}
