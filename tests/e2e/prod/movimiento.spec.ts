import { expect, type Page, test } from "@playwright/test";

/** Movimiento de la portada (DEV-19, ADR-0019), sobre el build de producción. */

/** Opacidad efectiva: la del elemento por la de sus ancestros. */
function effectiveOpacity(page: Page, selector: string) {
  return page.locator(selector).evaluateAll((els) =>
    els.map((el) => {
      let o = 1;
      for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
      return o;
    }),
  );
}

test.describe("movimiento de la portada", () => {
  test("con «reducir movimiento» todo queda visible y quieto, sin controles de pausa", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator("#hero-title")).toBeVisible();
    for (const sel of [".enter", ".t-line", ".method-title"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
    expect(running).toBe(0);
    await expect(page.getByRole("button", { name: /animación/ })).toHaveCount(0);
    // Las ilustraciones fuera de pantalla no se ocultan para dibujarse.
    await expect(page.locator(".draw[data-draw='armed']")).toHaveCount(0);
    await context.close();
  });

  test("sin JavaScript la sesión de la terminal se ve completa", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForTimeout(12_000);
    const values = await effectiveOpacity(page, ".t-line");
    expect(values.every((v) => v === 1), values.join(",")).toBe(true);
    await expect(page.locator(".draw[data-draw='armed']")).toHaveCount(0);
    await context.close();
  });

  test("la terminal se puede pausar, reanudar y repetir; su texto está entero para lectores de pantalla", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const term = page.locator(".term");
    // La sesión está entera en el DOM desde el principio: la animación es solo visual.
    await expect(term.locator("pre")).not.toHaveAttribute("aria-hidden", /.*/);
    await expect(term.locator("pre")).toContainText("12 pruebas pasaron");

    await term.getByRole("button", { name: "Pausar animación" }).click();
    await expect(term).toHaveAttribute("data-paused", "true");
    await expect(term.getByRole("button", { name: "Reanudar animación" })).toHaveAttribute("aria-pressed", "true");
    // Solo animaciones CSS: la transición de color del botón (hover) no forma parte de la sesión.
    const states = await term.evaluate((el) =>
      el
        .getAnimations({ subtree: true })
        .filter((a) => a instanceof CSSAnimation)
        .map((a) => a.playState),
    );
    expect(states.length).toBeGreaterThan(0);
    expect(states.every((s) => s !== "running")).toBe(true);

    await term.getByRole("button", { name: "Reanudar animación" }).click();
    await expect(term.getByRole("button", { name: "Repetir animación" })).toBeVisible({ timeout: 15_000 });
    await term.getByRole("button", { name: "Repetir animación" }).click();
    await expect(term.getByRole("button", { name: "Pausar animación" })).toBeVisible();
  });

  test("la metodología se puede pausar", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const steps = page.locator(".method");
    await steps.getByRole("button", { name: "Pausar animación" }).click();
    await expect(steps).toHaveAttribute("data-paused", "true");
    await expect(steps.getByRole("listitem")).toHaveCount(4);
  });

  test("las ilustraciones fuera de pantalla se dibujan al aparecer y quedan completas", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const art = page.locator("#metodologia .draw");
    await expect(art).toHaveAttribute("data-draw", "armed");
    await art.scrollIntoViewIfNeeded();
    await expect(art).toHaveAttribute("data-draw", "drawn");
    await expect
      .poll(() => art.locator("path[fill='none']").first().evaluate((p) => getComputedStyle(p).strokeDashoffset), {
        timeout: 5_000,
      })
      .toMatch(/^0(px)?$/);
    await expect
      .poll(() => effectiveOpacity(page, "#metodologia .draw svg text"), { timeout: 5_000 })
      .toEqual(expect.arrayContaining([1]));
  });
});
