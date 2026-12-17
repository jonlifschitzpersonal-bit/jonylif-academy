/**
 * Tokens de movimiento para GSAP (DEV-22, ADR-0024). Salen de tokens.css: el JS no tiene duraciones propias.
 * GSAP trabaja en segundos; las curvas son las equivalentes de --ease-out y --ease-in-out.
 */
export type MotionTokens = {
  micro: number;
  component: number;
  reveal: number;
  stagger: number;
  easeOut: string;
  easeInOut: string;
};

function seconds(name: string, fallbackMs: number) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return fallbackMs / 1000;
  return raw.endsWith("ms") ? n / 1000 : n;
}

export function motionTokens(): MotionTokens {
  return {
    micro: seconds("--dur-micro", 180),
    component: seconds("--dur-component", 320),
    reveal: seconds("--dur-reveal", 600),
    stagger: seconds("--stagger", 60),
    // cubic-bezier(0.22, 1, 0.36, 1) ≈ power3.out; cubic-bezier(0.65, 0, 0.35, 1) ≈ power2.inOut.
    easeOut: "power3.out",
    easeInOut: "power2.inOut",
  };
}
