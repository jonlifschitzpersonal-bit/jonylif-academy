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
}: Common & { href: `/${string}`; className?: string }) {
  return (
    <Link href={href} className={classes(variant, block, className)}>
      <Content arrow={arrow}>{children}</Content>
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
