"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** Preferencia del sistema, en el momento: el efecto se ajusta si cambia. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}

/**
 * Preferencia «reducir movimiento», en vivo. En el servidor se asume sin preferencia: el CSS ya deja todo quieto y
 * visible en ese caso (base.css), así que esto solo decide si mostrar controles como «Pausar».
 */
export function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
