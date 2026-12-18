"use client";

const QUERY = "(prefers-reduced-motion: reduce)";

/** Preferencia del sistema, en el momento: el efecto se ajusta si cambia. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}
