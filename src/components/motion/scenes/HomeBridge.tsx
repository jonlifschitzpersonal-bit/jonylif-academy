"use client";

import { useRef } from "react";
import { useScene } from "../scene";

/**
 * Puente hero → frase → formación (DEV-22, ADR-0024; PDF Motion Design V2 §03). Mientras sube el panel oscuro de la
 * formación, el brillo de cobre de HomeScroll baja de intensidad hacia el marfil: la escena cambia sin corte.
 * HomeScroll sigue dibujando el brillo; esto solo le baja la opacidad a su capa. Con «reducir movimiento», nada.
 */
export function HomeBridge({ target }: { target: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useScene(ref, ({ mode, gsap }) => {
    const atmo = document.querySelector<HTMLElement>(".atmo");
    const section = document.getElementById(target);
    if (mode === "reduced" || !atmo || !section) return;
    gsap.fromTo(
      atmo,
      { opacity: 1 },
      { opacity: 0.35, ease: "none", scrollTrigger: { trigger: section, start: "top bottom", end: "top 15%", scrub: true } },
    );
  });

  return <span ref={ref} hidden />;
}
