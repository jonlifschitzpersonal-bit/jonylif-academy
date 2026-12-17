"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useSyncExternalStore, type DependencyList, type RefObject } from "react";
import { motionTokens, type MotionTokens } from "./tokens";

/**
 * Primitiva única de las escenas de Motion Design V2 (DEV-22, ADR-0024).
 *
 * - Registra ScrollTrigger una sola vez y recalcula las medidas cuando cargan las fuentes.
 * - Cada escena arma su coreografía dentro de `gsap.matchMedia`, con tres casos:
 *   · `desktop`: 1024 px o más y sin «reducir movimiento». Admite escenas fijas (sticky) de duración limitada.
 *   · `mobile`: menos de 1024 px y sin «reducir movimiento». Flujo vertical, sin fijar ni scroll horizontal.
 *   · `reduced`: «reducir movimiento». No se anima nada: el estado en reposo del HTML ya es el final.
 * - Al desmontar (o al cambiar de caso) `matchMedia.revert()` deshace tweens, ScrollTriggers y estilos en línea:
 *   no quedan listeners al navegar con el router de Next.
 * - Marca la raíz con `data-scene="desktop|mobile|reduced"`: el CSS usa esa marca para la altura de las escenas
 *   fijas, así que sin JavaScript la sección es un bloque normal con todo visible.
 *
 * Regla de reposo visible (ADR-0019): el HTML y el CSS en reposo muestran el estado final. GSAP solo anima *desde*
 * otro estado cuando hay JavaScript y movimiento.
 */

export type SceneMode = "desktop" | "mobile" | "reduced";

export type SceneContext = {
  root: HTMLElement;
  mode: SceneMode;
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
  t: MotionTokens;
};

export type SceneBuild = (ctx: SceneContext) => void | (() => void);

const QUERIES = {
  desktop: "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
  mobile: "(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)",
  reduced: "(prefers-reduced-motion: reduce)",
} as const;

let registered = false;

export function ensureGsap() {
  if (!registered && typeof window !== "undefined") {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
    // Las fuentes autoalojadas cambian la altura de los títulos: medir otra vez cuando terminan de cargar.
    void document.fonts?.ready.then(() => ScrollTrigger.refresh());
  }
  return { gsap, ScrollTrigger };
}

let anchorQueued = false;

/**
 * Al armarse, las escenas fijas estiran la página (data-scene cambia su altura). Si se llegó con un ancla
 * (`/#sobre-mi`), el navegador o el router ya saltaron a ella con las alturas viejas y el destino quedó más abajo:
 * se vuelve a alinear una vez, en el cuadro siguiente al montaje. No actúa en cambios de caso posteriores (resize),
 * para no mover a quien ya está recorriendo la página.
 */
function realignAnchorOnce() {
  if (anchorQueued) return;
  anchorQueued = true;
  requestAnimationFrame(() => {
    anchorQueued = false;
    const id = decodeURIComponent(window.location.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (target) target.scrollIntoView({ block: "start" });
  });
}

export function useScene<T extends HTMLElement>(ref: RefObject<T | null>, build: SceneBuild, deps: DependencyList = []) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    ensureGsap();
    const t = motionTokens();
    const mm = gsap.matchMedia(root);
    mm.add(QUERIES, (c) => {
      const { desktop, mobile } = c.conditions as Record<keyof typeof QUERIES, boolean>;
      const mode: SceneMode = desktop ? "desktop" : mobile ? "mobile" : "reduced";
      root.dataset.scene = mode;
      // La altura de la escena cambia con data-scene: medir con el diseño ya aplicado.
      requestAnimationFrame(() => ScrollTrigger.refresh());
      const cleanup = build({ root, mode, gsap, ScrollTrigger, t });
      return () => {
        cleanup?.();
        delete root.dataset.scene;
      };
    });
    realignAnchorOnce();
    return () => mm.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- las dependencias las decide cada escena
  }, deps);
}

/** Paso discreto (0…n-1) para un progreso 0–1. El último paso llega antes del final, para que se vea entero. */
export function stepAt(progress: number, steps: number) {
  return Math.min(steps - 1, Math.max(0, Math.floor(progress * steps * 1.08)));
}

const noSubscribe = () => () => {};

/** `true` solo en el navegador, después de hidratar: para mostrar controles que sin JavaScript no harían nada. */
export function useHydrated() {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/**
 * Aparece una vez al entrar en pantalla, desde `from` hasta su estado en reposo. Si ya estaba a la vista al montar,
 * no se toca: nunca se esconde algo que la persona ya está viendo (ADR-0019).
 */
export function enterOnce(el: Element, from: gsap.TweenVars, vars: gsap.TweenVars = {}) {
  if (el.getBoundingClientRect().top < window.innerHeight) return null;
  return gsap.from(el, { ...from, ...vars, scrollTrigger: { trigger: el, start: "top 85%", once: true } });
}
