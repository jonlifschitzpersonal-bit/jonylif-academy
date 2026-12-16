"use client";

import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/components/motion/useReducedMotion";
import { ILLUSTRATIONS, type IllustrationName } from "./illustrations";

/**
 * Ilustración editorial cuyos trazos se dibujan una vez al entrar en pantalla (DEV-19, ADR-0019).
 * - Si ya estaba visible al cargar, con «reducir movimiento» o sin JS, queda dibujada y quieta: nunca se oculta
 *   algo que la persona ya está viendo.
 * - El SVG es contenido estático propio (illustrations.ts); solo se le agrega pathLength para medir los trazos.
 * - Decorativa salvo que se pase `label`, como <Illustration>.
 */
export function DrawIllustration({
  name,
  label,
  framed = false,
  zoom = false,
}: {
  name: IllustrationName;
  label?: string | undefined;
  framed?: boolean;
  /** Crece hasta su tamaño mientras sube su sección (HomeScroll, DEV-20). */
  zoom?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"static" | "armed" | "drawn">("static");

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || !("IntersectionObserver" in window)) return;
    let first = true;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (first) {
          first = false;
          if (visible) io.disconnect();
          else setState("armed");
          return;
        }
        if (visible) {
          io.disconnect();
          requestAnimationFrame(() => setState("drawn"));
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const html = { __html: ILLUSTRATIONS[name].replaceAll("<path ", '<path pathLength="1" ') };
  const className = framed ? "art art-framed draw" : "art draw";
  const zoomAttr = zoom ? "" : undefined;
  return label ? (
    <div ref={ref} className={className} data-draw={state} data-zoom={zoomAttr} role="img" aria-label={label} dangerouslySetInnerHTML={html} />
  ) : (
    <div ref={ref} className={className} data-draw={state} data-zoom={zoomAttr} aria-hidden="true" dangerouslySetInnerHTML={html} />
  );
}
