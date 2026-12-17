"use client";

import { useRef, type ReactNode } from "react";
import { enterOnce, useScene } from "../scene";

/**
 * Instructor: autoridad y lectura (DEV-22, ADR-0024; PDF Motion Design V2 §09). Envuelve a InstructorSection.
 * - Retrato: se descubre con una máscara y se desplaza un poco con el scroll (profundidad corta).
 * - Biografía: los párrafos aparecen en grupos, una vez, sin bloquear la lectura.
 * - Cifras (`data-count`): suben una vez al entrar. El ancho queda reservado (cifras tabulares y ancho mínimo del
 *   valor final) y los lectores de pantalla leen siempre el valor final.
 * Lo que ya estaba a la vista al cargar no se anima. Con «reducir movimiento», nada se mueve.
 */
export function InstructorScene({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useScene(ref, ({ root, mode, gsap, t }) => {
    if (mode === "reduced") return;
    const figure = root.querySelector<HTMLElement>(".portrait-photo");
    const img = figure?.querySelector("img");
    if (figure && img) {
      enterOnce(img, { clipPath: "inset(100% 0% 0% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: t.reveal * 1.4, ease: t.easeOut });
      if (mode === "desktop") {
        gsap.fromTo(figure, { y: 24 }, { y: -24, ease: "none", scrollTrigger: { trigger: figure, start: "top bottom", end: "bottom top", scrub: true } });
      }
    }

    const paras = root.querySelectorAll<HTMLElement>(".instructor > .stack > p");
    paras.forEach((p, i) => enterOnce(p, { opacity: 0, y: 16 }, { duration: t.reveal, delay: i * t.stagger * 2, ease: t.easeOut }));

    for (const el of root.querySelectorAll<HTMLElement>("[data-count]")) {
      const final = el.dataset.count ?? "";
      const m = final.match(/^(\D*)(\d+)(\D*)$/);
      if (!m || el.getBoundingClientRect().top < window.innerHeight) continue;
      const [, pre, num, post] = m;
      const target = Number(num);
      const state = { v: 0 };
      // Ancho reservado: el del valor final, así la cifra no empuja nada mientras cuenta.
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;
      el.textContent = `${pre}0${post}`;
      gsap.to(state, {
        v: target,
        duration: t.reveal * 2.2,
        ease: t.easeOut,
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
        onUpdate: () => {
          el.textContent = `${pre}${Math.round(state.v)}${post}`;
        },
        onComplete: () => {
          el.textContent = final;
        },
      });
    }
    return () => {
      for (const el of root.querySelectorAll<HTMLElement>("[data-count]")) {
        el.textContent = el.dataset.count ?? "";
        el.style.minWidth = "";
      }
    };
  });

  return (
    <div ref={ref} className="mv2-instructor">
      {children}
    </div>
  );
}
