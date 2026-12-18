"use client";

import { useEffect, useRef } from "react";

/**
 * Pasa el encabezado a píldora flotante al bajar (ADR-0027). Solo marca `data-floating` en el <header>: el aspecto lo
 * da el CSS. Sin JavaScript el encabezado queda quieto arriba de todo.
 */
export function HeaderFloat() {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const header = ref.current?.closest("header");
    if (!header) return;
    const update = () => {
      header.dataset.floating = String(window.scrollY > 24);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return <span ref={ref} hidden />;
}
