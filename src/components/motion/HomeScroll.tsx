"use client";

import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./useReducedMotion";

/**
 * Escena de scroll de la portada (DEV-20, ADR-0020).
 * - Brillo de cobre: un canvas de 96×60 que el CSS estira a toda la ventana (el reescalado bilineal lo suaviza).
 *   Cuelga de arriba como un cuenco; al bajar se hunde y se abre hasta inundar la pantalla, y ahí aparece la frase
 *   fija (.statement).
 * - Revelado letra por letra según el scroll de los textos con `data-reveal="scroll"` (RevealText).
 * - `data-fade`: aparecen una vez al entrar en pantalla. `data-zoom`: la ilustración crece hasta su tamaño mientras sube su panel.
 *   `.method`: los pasos avanzan con el scroll.
 * Reglas: el estado en reposo del HTML es el final (sin JS todo se ve); con «reducir movimiento» no se oculta ni
 * se mueve nada y el brillo queda quieto. Los colores salen de los tokens de tokens.css.
 */

type RGB = [number, number, number];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${c[0] | 0}, ${c[1] | 0}, ${c[2] | 0})`;

function parseColor(v: string): RGB {
  const s = v.trim();
  if (s.startsWith("#")) {
    const h = s.length === 4 ? [...s.slice(1)].map((c) => c + c).join("") : s.slice(1, 7);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = s.match(/[\d.]+/g) ?? ["0", "0", "0"];
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

/* ---------- Brillo: forma del cuenco ---------- */

const KEYS = {
  q: [0, 0.03, 0.08, 0.18, 0.4, 0.66, 0.87, 1.15, 1.43, 1.8],
  tip: [0.3, 0.45, 0.65, 0.8, 0.95, 1.05, 1.05, 1.1, 1.3, 2.4],
  half: [0.34, 0.38, 0.38, 0.38, 0.38, 0.46, 0.66, 0.9, 1.6, 3.0],
  soft: [0.22, 0.26, 0.22, 0.22, 0.19, 0.16, 0.13, 0.1, 0.1, 0.1],
};

function keyAt(arr: number[], q: number) {
  const qs = KEYS.q;
  if (q <= qs[0]!) return arr[0]!;
  for (let i = 1; i < qs.length; i++) {
    if (q <= qs[i]!) {
      const t = (q - qs[i - 1]!) / (qs[i]! - qs[i - 1]!);
      return arr[i - 1]! + (arr[i]! - arr[i - 1]!) * t;
    }
  }
  return arr[arr.length - 1]!;
}

type Bowl = { tip: number; half: number; soft: number };
const W = 96;
const H = 60;
const ROUND = 0.25;

function drawBowl(ctx: CanvasRenderingContext2D, img: ImageData, b: Bowl, colors: { out: RGB; rim: RGB; core: RGB }) {
  const data = img.data;
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const { tip, half, soft } = b;
  const N = 48;
  const xs = new Float64Array(N);
  const ys = new Float64Array(N);
  const live = tip > 0.01;
  if (live) {
    for (let k = 0; k < N; k++) {
      const yy = -0.3 + ((tip + 0.3) * k) / (N - 1);
      ys[k] = yy;
      xs[k] = half * aspect * Math.pow(Math.max(0, 1 - yy / tip), 0.72);
    }
  }
  for (let y = 0; y < H; y++) {
    const py = (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const px = Math.abs((x + 0.5) / W - 0.5) * aspect;
      let g = 0;
      if (live) {
        let d2 = Infinity;
        for (let k = 0; k < N - 1; k++) {
          const ax = xs[k]!;
          const ay = ys[k]!;
          const dx = xs[k + 1]! - ax;
          const dy = ys[k + 1]! - ay;
          const len = dx * dx + dy * dy || 1e-9;
          const t = clamp(((px - ax) * dx + (py - ay) * dy) / len);
          const ex = ax + dx * t - px;
          const ey = ay + dy * t - py;
          const dd = ex * ex + ey * ey;
          if (dd < d2) d2 = dd;
        }
        const inside = py < tip && px < half * aspect * Math.pow(Math.max(0, 1 - py / tip), 0.72);
        const sd = (inside ? -Math.sqrt(d2) : Math.sqrt(d2)) - ROUND;
        g = 1 - smooth((sd + soft) / (2 * soft));
      }
      const c = g < 0.38 ? mix(colors.out, colors.rim, smooth(g / 0.38)) : mix(colors.rim, colors.core, smooth((g - 0.38) / 0.62));
      const o = (y * W + x) * 4;
      data[o] = c[0];
      data[o + 1] = c[1];
      data[o + 2] = c[2];
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------- Revelado letra por letra ---------- */

type Reveal = {
  chars: HTMLElement[];
  finals: RGB[];
  ghost: RGB;
  accent: RGB;
  spread: number;
  progress: () => number;
  last: number;
};

function paint(r: Reveal, p: number) {
  if (Math.abs(p - r.last) < 0.0005) return;
  r.last = p;
  const n = r.chars.length;
  r.chars.forEach((c, i) => {
    const t = clamp((p * (1 + r.spread) - i / n) / r.spread);
    if (t >= 1) {
      c.style.opacity = "";
      c.style.color = "";
      c.style.filter = "";
      return;
    }
    let op: number;
    let col: RGB;
    let blur: number;
    if (t < 0.35) {
      const k = t / 0.35;
      op = k;
      col = r.ghost;
      blur = 8 - 6.5 * k;
    } else if (t < 0.7) {
      const k = (t - 0.35) / 0.35;
      op = 1;
      col = mix(r.ghost, r.accent, k);
      blur = 1.5 * (1 - k);
    } else {
      const k = (t - 0.7) / 0.3;
      op = 1;
      col = mix(r.accent, r.finals[i]!, k);
      blur = 0;
    }
    c.style.opacity = op.toFixed(3);
    c.style.color = css(col);
    c.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
  });
}

export function HomeScroll() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const atmoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const atmo = atmoRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !atmo || !ctx) return;
    const img = ctx.createImageData(W, H);
    const token = (name: string) => parseColor(getComputedStyle(document.documentElement).getPropertyValue(name));
    const colors = { out: token("--ivory"), rim: token("--glow-rim"), core: token("--glow-core") };
    const statement = document.querySelector<HTMLElement>(".statement");
    const statementText = statement?.querySelector<HTMLElement>(".statement-text") ?? null;
    const vh = () => window.innerHeight || 1;
    /** Progreso de la escena en «pantallas», escalado para que la frase se fije en q≈0,69 como en el diseño. */
    const sceneQ = () => {
      if (!statement) return window.scrollY / vh();
      const top = statement.getBoundingClientRect().top + window.scrollY;
      return (window.scrollY * 0.69) / Math.max(top, 1);
    };
    const restBowl = (): Bowl => ({ tip: keyAt(KEYS.tip, 0), half: keyAt(KEYS.half, 0), soft: keyAt(KEYS.soft, 0) });
    const atmoVisible = () => !statement || statement.getBoundingClientRect().bottom > 0;

    if (prefersReducedMotion()) {
      // Quieto: el brillo en reposo, una vez, y nada oculto. Se apaga al pasar la frase.
      drawBowl(ctx, img, restBowl(), colors);
      const onScroll = () => {
        atmo.style.visibility = atmoVisible() ? "" : "hidden";
      };
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }

    /* Textos que se revelan con el scroll */
    const reveals: Reveal[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('[data-reveal="scroll"]')) {
      const chars = [...el.querySelectorAll<HTMLElement>(".reveal-char")];
      const finals = chars.map((c) => parseColor(getComputedStyle(c).color));
      const inStatement = !!statement?.contains(el);
      const dark = !!el.closest(".dark");
      const section = el.closest<HTMLElement>("section") ?? el;
      reveals.push({
        chars,
        finals,
        ghost: inStatement ? token("--ivory") : dark ? token("--warm-grey") : token("--stone"),
        accent: inStatement ? token("--copper-ink") : token("--copper"),
        spread: inStatement ? 0.16 : 0.35,
        progress: inStatement
          ? () => clamp((sceneQ() - 0.56) / 2.03)
          : () => clamp((0.8 - section.getBoundingClientRect().top / vh()) / 0.65),
        last: -1,
      });
    }

    /* Aparecer una vez al entrar en pantalla (solo lo que arranca fuera de la vista) */
    const fades = [...document.querySelectorAll<HTMLElement>("[data-fade]")];
    for (const el of fades) if (el.getBoundingClientRect().top > vh()) el.dataset.fade = "armed";
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting && el.dataset.fade === "armed") {
            el.dataset.fade = "in";
            io.unobserve(el);
          }
        }
      },
      { threshold: 0.15 },
    );
    for (const el of fades) if (el.dataset.fade === "armed") io.observe(el);

    const zooms = [...document.querySelectorAll<HTMLElement>("[data-zoom]")];
    const methods = [...document.querySelectorAll<HTMLElement>(".method")];

    const updateDom = () => {
      const q = sceneQ();
      if (statementText) {
        const s = clamp((q - 0.69) / 0.74);
        statementText.style.transform = `translateY(${(0.205 * (1 - s) ** 2 * vh()).toFixed(1)}px)`;
      }
      for (const r of reveals) paint(r, r.progress());
      for (const z of zooms) {
        const top = (z.closest("section") ?? z).getBoundingClientRect().top;
        z.style.setProperty("--zoom", (0.9 + 0.1 * clamp(1.15 - top / vh())).toFixed(4));
      }
      for (const m of methods) {
        const p = clamp((0.85 - m.getBoundingClientRect().top / vh()) / 0.6);
        m.querySelectorAll<HTMLElement>(".method-step").forEach((li, i) => {
          const fill = clamp(p * 4 - i);
          li.style.setProperty("--fill", fill.toFixed(3));
          li.dataset.state = fill >= 1 ? "done" : fill > 0 ? "active" : "";
        });
      }
      atmo.style.visibility = atmoVisible() ? "" : "hidden";
    };

    /* Brillo: intro de 1,3 s (cae desde arriba y florece) y luego sigue al scroll con algo de inercia. Sin movimiento
       propio: cuando llega a su lugar el ciclo se detiene (sin gasto de CPU, y nada se mueve solo más de 5 s). */
    const start: Bowl = { tip: -0.3, half: 0.3, soft: 0.1 };
    let cur: Bowl = { ...start };
    const t0 = performance.now();
    let raf = 0;
    let running = false;
    const frame = (now: number) => {
      const q = sceneQ();
      const tgt: Bowl = { tip: keyAt(KEYS.tip, q), half: keyAt(KEYS.half, q), soft: keyAt(KEYS.soft, q) };
      const intro = (now - t0 - 250) / 1050;
      let settled = false;
      if (intro < 1) {
        const e = smooth(Math.max(0, intro));
        cur = { tip: start.tip + (tgt.tip - start.tip) * e, half: start.half + (tgt.half - start.half) * e, soft: start.soft + (tgt.soft - start.soft) * e };
      } else {
        const d = Math.max(Math.abs(tgt.tip - cur.tip), Math.abs(tgt.half - cur.half), Math.abs(tgt.soft - cur.soft));
        settled = d < 0.0015;
        cur = settled
          ? tgt
          : { tip: cur.tip + (tgt.tip - cur.tip) * 0.12, half: cur.half + (tgt.half - cur.half) * 0.12, soft: cur.soft + (tgt.soft - cur.soft) * 0.12 };
      }
      drawBowl(ctx, img, cur, colors);
      if (!settled && atmoVisible() && !document.hidden) raf = requestAnimationFrame(frame);
      else running = false;
    };
    const ensureLoop = () => {
      if (!running && atmoVisible() && !document.hidden) {
        running = true;
        raf = requestAnimationFrame(frame);
      }
    };

    let pending = 0;
    const onScroll = () => {
      if (!pending)
        pending = requestAnimationFrame(() => {
          pending = 0;
          updateDom();
        });
      ensureLoop();
    };

    updateDom();
    ensureLoop();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    document.addEventListener("visibilitychange", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(pending);
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("visibilitychange", onScroll);
    };
  }, []);

  return (
    <div ref={atmoRef} className="atmo" aria-hidden="true">
      <canvas ref={canvasRef} width={W} height={H} />
    </div>
  );
}
