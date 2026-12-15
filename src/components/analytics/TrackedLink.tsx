"use client";

import type { AnchorHTMLAttributes } from "react";
import { sendEvent, type TrackedEvent } from "./send";

/**
 * Enlace con clic medido (DEV-13): un clic, no una transferencia. Mismo <a> de siempre (sin next/link: archivos
 * que el servidor revalida); el evento no demora ni condiciona la descarga.
 */
export function TrackedLink({ event, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { event: TrackedEvent }) {
  return (
    <a
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        sendEvent(event);
      }}
    />
  );
}
