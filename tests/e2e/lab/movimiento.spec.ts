import { expect, test } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath } from "../helpers";

/** Prototipo de movimiento (DEV-19): solo laboratorio. */
const LAB = "/laboratorio/movimiento";

/** Opacidad efectiva: la del elemento por la de sus ancestros. */
async function effectiveOpacity(page: import("@playwright/test").Page, selector: string) {
  return page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    }),
  );
}

test.describe("prototipo de movimiento (laboratorio)", () => {
  for (const width of WIDTHS) {
    test(`sin overflow horizontal a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(LAB);
      await page.evaluate(() => document.fonts.ready);
      await expectNoHorizontalOverflow(page);
    });
  }

  for (const width of [390, 1440]) {
    test(`axe WCAG A/AA con la animación terminada a ${width}px`, async ({ page }) => {
      // Espera la sesión entera de la terminal (~9 s) antes de axe, que en next dev ya es lento.
      test.slow();
      await page.setViewportSize({ width, height: 900 });
      await page.goto(LAB);
      await expect(page.getByRole("button", { name: "Repetir animación" })).toBeVisible({ timeout: 15_000 });
      // El ciclo de la metodología (3 vueltas, ~35 s) se lleva a su estado final, que es el de reposo: axe mide ese
      // estado y el helper ya no tiene que esperarlo. Los estados intermedios usan los mismos tokens de color.
      await page.evaluate(() => {
        for (const a of document.getAnimations()) if (a.effect?.getTiming().iterations !== Infinity) a.finish();
      });
      await expectNoAxeViolations(page);
      if (width === 1440) await page.screenshot({ path: shotPath("lab-movimiento-1440"), fullPage: true });
    });
  }

  test("con «reducir movimiento» todo queda visible y quieto, sin controles de pausa", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(LAB);
    await expect(page.locator("#hero-title")).toBeVisible();
    for (const sel of [".enter", ".t-line", ".step-title"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
    const running = await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === "running" && !(a instanceof CSSTransition)).length,
    );
    expect(running).toBe(0);
    await expect(page.getByRole("button", { name: /animación/ })).toHaveCount(0);
    // Las ilustraciones fuera de pantalla no se ocultan: no se arman para dibujarse.
    await expect(page.locator(".draw[data-draw='armed']")).toHaveCount(0);
    await context.close();
  });

  test("la terminal se puede pausar, reanudar y repetir; tiene un texto equivalente", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LAB);
    const term = page.locator(".term");
    await expect(term.locator(".sr-only")).toContainText("12 pasan");

    const pause = page.getByRole("button", { name: "Pausar animación" }).first();
    await pause.click();
    await expect(term).toHaveAttribute("data-paused", "true");
    await expect(page.getByRole("button", { name: "Reanudar animación" }).first()).toHaveAttribute("aria-pressed", "true");
    // Solo animaciones CSS: la transición de color del botón (hover) no forma parte de la sesión.
    const states = await term.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((a) => a instanceof CSSAnimation)
        .map((a) => a.playState),
    );
    expect(states.length).toBeGreaterThan(0);
    expect(states.every((s) => s !== "running")).toBe(true);

    await page.getByRole("button", { name: "Reanudar animación" }).first().click();
    await expect(page.getByRole("button", { name: "Repetir animación" })).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Repetir animación" }).click();
    await expect(page.getByRole("button", { name: "Pausar animación" }).first()).toBeVisible();
  });

  test("las ilustraciones fuera de pantalla se dibujan al aparecer y quedan completas", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LAB);
    const art = page.locator("#metodologia .draw");
    await expect(art).toHaveAttribute("data-draw", "armed");
    await art.scrollIntoViewIfNeeded();
    await expect(art).toHaveAttribute("data-draw", "drawn");
    await expect
      .poll(() => art.locator("path[fill='none']").first().evaluate((p) => getComputedStyle(p).strokeDashoffset), {
        timeout: 5_000,
      })
      .toMatch(/^0(px)?$/);
  });
});
