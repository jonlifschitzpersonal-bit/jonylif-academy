import { writeFileSync, mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { LINKS_NOT_TABBABLE, expectNoAxeViolations, expectNoHorizontalOverflow } from "../helpers";

/**
 * DEV-14 (P04 §9, QA-08 a QA-10): comprobaciones automáticas de WCAG 2.2 AA que axe no cubre del todo, sobre el
 * build real. Detectan; no certifican conformidad: el lector de pantalla y la revisión humana siguen pendientes.
 */
const PAGES = ["/", "/curso/claude-code", "/ayuda", "/privacidad", "/terminos", "/no-existe"] as const;

/**
 * Elementos con texto recortado por overflow oculto (pérdida de contenido). Excluye el skip link fuera de pantalla y
 * `.sr-only`: texto para lectores de pantalla recortado a propósito, que no se pierde (lo leen) ni debe verse. Lo usa
 * la frase de la portada que se revela letra por letra (DEV-20): la versión visible, partida en letras, va oculta
 * para lectores y la entera va en `.sr-only`.
 */
async function clippedText(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (el.closest(".skip, .sr-only")) continue;
      const s = getComputedStyle(el);
      const hidesX = s.overflowX === "hidden" || s.overflowX === "clip";
      const hidesY = s.overflowY === "hidden" || s.overflowY === "clip";
      if (!hidesX && !hidesY) continue;
      if (!el.innerText?.trim()) continue;
      if ((hidesX && el.scrollWidth > el.clientWidth + 1) || (hidesY && el.scrollHeight > el.clientHeight + 1)) {
        out.push(`${el.tagName.toLowerCase()}.${el.className}`);
      }
    }
    return out;
  });
}

/** Texto que se sale del ancho de la ventana sin que la página desborde (cortado por el borde). */
async function textBeyondViewport(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || parent.closest(".skip, .sr-only") || !n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width > 0 && (r.right > w + 1 || r.left < -1)) out.push(n.textContent.trim().slice(0, 40));
      }
    }
    return [...new Set(out)];
  });
}

const TEXT_SPACING_CSS = `*, *::before, *::after {
  line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important;
}
p { margin-bottom: 2em !important; }`;

for (const path of PAGES) {
  test.describe(`${path} (WCAG 2.2, build de producción)`, () => {
    test("idioma español, título propio y landmarks únicos", async ({ page }) => {
      await page.goto(path);
      expect(await page.locator("html").getAttribute("lang")).toBe("es");
      expect((await page.title()).length).toBeGreaterThan(10);
      await expect(page.getByRole("main")).toHaveCount(1);
      await expect(page.getByRole("banner")).toHaveCount(1);
      await expect(page.getByRole("contentinfo")).toHaveCount(1);
    });

    test("1.4.4 y 1.4.10: zoom de página al 200 % (640 px) y al 400 % (320 px) sin desbordes ni recortes", async ({ page }) => {
      for (const width of [640, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await expectNoHorizontalOverflow(page);
        expect(await clippedText(page), `recortes a ${width}px`).toEqual([]);
        expect(await textBeyondViewport(page), `texto fuera de la ventana a ${width}px`).toEqual([]);
      }
    });

    test("1.4.4: letra al 200 % (tamaño raíz) sin desbordes ni recortes", async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(path);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await page.evaluate(() => document.fonts.ready);
      await expectNoHorizontalOverflow(page);
      expect(await clippedText(page)).toEqual([]);
      expect(await textBeyondViewport(page)).toEqual([]);
    });

    test("1.4.12: espaciado de texto ampliado sin pérdida de contenido (320 y 1280 px)", async ({ page }) => {
      for (const width of [320, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await page.addStyleTag({ content: TEXT_SPACING_CSS });
        await page.evaluate(() => document.fonts.ready);
        await expectNoHorizontalOverflow(page);
        expect(await clippedText(page), `recortes a ${width}px`).toEqual([]);
        expect(await textBeyondViewport(page), `texto fuera de la ventana a ${width}px`).toEqual([]);
      }
    });

    test("2.1.1, 2.1.2, 2.4.3, 2.4.7, 2.4.11 y 1.4.11: recorrido con Tab — foco visible, no tapado, con contraste y sin trampas", async ({
      page,
      browserName,
    }) => {
      test.skip(browserName === "webkit", LINKS_NOT_TABBABLE);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      const seen: string[] = [];
      const problems: string[] = [];
      let firstOrder = -1;
      let wrapped = false;
      for (let i = 0; i < 80; i++) {
        await page.keyboard.press("Tab");
        const info = await page.evaluate((step) => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          // Cada elemento se marca la primera vez que recibe el foco: volver a uno marcado es dar la vuelta o un bucle.
          const first = el.dataset.qaFocus === undefined;
          if (first) el.dataset.qaFocus = String(step);
          el.scrollIntoView({ block: "center" });
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const covered = !!top && top !== el && !el.contains(top) && !top.contains(el);
          // Color de fondo efectivo detrás del contorno: el primer ancestro con fondo opaco.
          const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
          let bg = [255, 255, 255];
          for (let a: HTMLElement | null = el.parentElement; a; a = a.parentElement) {
            const [r0, g0, b0, al = 1] = parse(getComputedStyle(a).backgroundColor);
            if (al > 0.5) {
              bg = [r0!, g0!, b0!];
              break;
            }
          }
          const lum = ([r1, g1, b1]: number[]) => {
            const f = (v: number) => {
              const x = v / 255;
              return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * f(r1!) + 0.7152 * f(g1!) + 0.0722 * f(b1!);
          };
          const oc = parse(s.outlineColor);
          const [l1, l2] = [lum(oc), lum(bg)].sort((x, y) => y - x);
          return {
            id: `${el.tagName.toLowerCase()}:${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}`,
            first,
            order: Number(el.dataset.qaFocus),
            outline: s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2,
            contrast: (l1! + 0.05) / (l2! + 0.05),
            covered,
            visible: r.width > 0 && r.height > 0,
          };
        }, i);
        if (!info) continue;
        if (!info.first) {
          // Volver al primero es dar la vuelta completa (sin trampa); volver a otro sería un bucle.
          expect(info.order, `el foco volvió a ${info.id} antes de recorrer todo`).toBe(firstOrder);
          wrapped = true;
          break;
        }
        if (firstOrder === -1) firstOrder = info.order;
        seen.push(info.id);
        if (!info.visible) problems.push(`${info.id}: foco en elemento invisible`);
        if (!info.outline) problems.push(`${info.id}: sin contorno de foco`);
        if (info.contrast < 3) problems.push(`${info.id}: contraste del foco ${info.contrast.toFixed(2)}:1`);
        if (info.covered) problems.push(`${info.id}: foco tapado por otro elemento`);
      }
      expect(seen.length, "elementos enfocables").toBeGreaterThan(2);
      expect(wrapped, "el foco recorre la página y vuelve al principio (sin trampa)").toBe(true);
      expect(problems).toEqual([]);
    });

    test("2.3.3: con movimiento reducido no hay transiciones ni animaciones", async ({ page }) => {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(path);
      const moving = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("*")]
          .filter((el) => {
            const s = getComputedStyle(el);
            const t = Math.max(...s.transitionDuration.split(",").map((v) => parseFloat(v)));
            const a = Math.max(...s.animationDuration.split(",").map((v) => parseFloat(v)));
            return t > 0.01 || (s.animationName !== "none" && a > 0.01);
          })
          .map((el) => el.tagName.toLowerCase() + "." + el.className),
      );
      expect(moving).toEqual([]);
    });

    test("estado hover: los enlaces y botones mantienen contraste AA (axe sobre el estado)", async ({ page, isMobile }) => {
      test.skip(isMobile, "sin hover en pantallas táctiles");
      // Hasta 12 pasadas de axe: en WebKit tarda de 22 a 32 s, al borde de los 30 s por defecto (DEV-15). Solo se
      // amplía el tiempo; lo que se comprueba no cambia.
      test.slow();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(path);
      const targets = page.locator("main a:visible, main button:visible, header a:visible, footer a:visible");
      const n = Math.min(await targets.count(), 12);
      for (let i = 0; i < n; i++) {
        await targets.nth(i).hover();
        await expectNoAxeViolations(page);
      }
    });
  });
}

/**
 * 2.5.8 (AA) lo controla axe («target-size»). Aquí se registran los objetivos por debajo de 44×44 px, el tamaño
 * preferido de P04 §9 (AAA 2.5.5): es evidencia para el informe, no un fallo.
 */
test("objetivos táctiles: inventario de los menores a 44×44 px (evidencia)", async ({ page }) => {
  const rows: { path: string; width: number; target: string; w: number; h: number }[] = [];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(path);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("a[href], button, input, summary, [role=button]")]
          .filter((el) => !el.closest(".skip") && el.getClientRects().length > 0)
          .map((el) => {
            const r = el.getBoundingClientRect();
            return { target: `${el.tagName.toLowerCase()}:${(el.textContent ?? "").trim().slice(0, 30)}`, w: Math.round(r.width), h: Math.round(r.height) };
          })
          .filter((t) => t.w < 44 || t.h < 44),
      );
      rows.push(...small.map((s) => ({ path, width, ...s })));
    }
  }
  mkdirSync("test-results/dev-14", { recursive: true });
  writeFileSync(`test-results/dev-14/objetivos-${test.info().project.name}.json`, JSON.stringify(rows, null, 2));
});
