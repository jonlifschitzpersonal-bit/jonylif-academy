import { expect, type Page, test } from "@playwright/test";

/** Movimiento de la portada (DEV-19, ADR-0019) y escena de scroll (DEV-20, ADR-0020), sobre el build de producción. */

const HERO_TITLE = "Aprende a construir con inteligencia artificial.";
const STATEMENT =
  "Aprende mediante ejemplos progresivos. Comprueba qué funciona y corrige los problemas antes de continuar.";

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
    for (const sel of [".enter", ".t-line", ".method-title", ".reveal-char", "[data-fade]", ".robots-check"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
    expect(running).toBe(0);
    await expect(page.getByRole("button", { name: /animación/ })).toHaveCount(0);
    // Las ilustraciones fuera de pantalla no se ocultan para dibujarse, ni las tarjetas para aparecer.
    await expect(page.locator(".draw[data-draw='armed']")).toHaveCount(0);
    await expect(page.locator("[data-fade='armed']")).toHaveCount(0);
    // La frase no queda fija ni ocupa tres pantallas: es un bloque normal.
    expect(await page.locator(".statement-pin").evaluate((el) => getComputedStyle(el).position)).toBe("static");
    // Al bajar, nada se mueve ni cambia de color.
    await page.evaluate(() => window.scrollTo(0, 2500));
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({
      running: document.getAnimations().filter((a) => a.playState === "running").length,
      styled: [...document.querySelectorAll<HTMLElement>(".reveal-char")].filter((c) => c.style.opacity !== "").length,
    }));
    expect(after).toEqual({ running: 0, styled: 0 });
    await context.close();
  });

  test("sin JavaScript la sesión de la terminal se ve completa", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForTimeout(12_000);
    for (const sel of [".t-line", ".reveal-char", "[data-fade]", ".robots-check"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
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

  test("los títulos partidos en letras conservan su nombre y la frase fija se lee entera", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: HERO_TITLE })).toBeVisible();
    for (const name of ["Claude Code: De Cero a Experto", "De las ideas a proyectos reales.", "Todo empieza con una idea."]) {
      await expect(page.getByRole("heading", { level: 2, name })).toHaveCount(1);
    }
    // Las letras sueltas van ocultas para lectores; el texto entero, en el párrafo.
    await expect(page.locator(".reveal").first()).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator(".statement-text")).toHaveText(new RegExp(`^${STATEMENT}`));
    // El título del hero termina completo.
    await expect.poll(() => effectiveOpacity(page, "#hero-title .reveal-char"), { timeout: 5_000 }).not.toContain(0);
    await expect
      .poll(async () => (await effectiveOpacity(page, "#hero-title .reveal-char")).every((v) => v === 1), { timeout: 5_000 })
      .toBe(true);
  });

  test("la frase se revela con el scroll y queda completa", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const chars = page.locator(".statement-text .reveal-char");
    // Arriba de todo, la frase todavía no se ve.
    await expect.poll(() => chars.last().evaluate((c) => getComputedStyle(c).opacity)).toBe("0");
    // A mitad de la escena, una parte.
    const statementTop = await page.locator(".statement").evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(statementTop * 2.2));
    await expect
      .poll(async () => {
        const v = await effectiveOpacity(page, ".statement-text .reveal-char");
        return v.filter((o) => o === 1).length;
      })
      .toBeGreaterThan(0);
    // Al final de la escena, entera y en su color.
    await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>(".statement")!;
      window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight);
    });
    await expect.poll(async () => (await effectiveOpacity(page, ".statement-text .reveal-char")).every((v) => v === 1)).toBe(true);
    const styled = await chars.evaluateAll((cs) => cs.filter((c) => (c as HTMLElement).style.color !== "").length);
    expect(styled).toBe(0);
  });

  test("la metodología avanza con el scroll, sin reproducción automática ni pausa", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const method = page.locator(".method");
    await expect(method.getByRole("listitem")).toHaveCount(4);
    await expect(method.getByRole("button")).toHaveCount(0);
    await expect(method.locator("[data-state='done']")).toHaveCount(0);
    await method.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await expect(method.locator(".method-step[data-state='done']")).toHaveCount(4);
  });

  test("las tarjetas aparecen al entrar en pantalla y quedan visibles", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const cards = page.locator("#resultados [data-fade]");
    await expect(cards).toHaveCount(3);
    await expect(cards.first()).toHaveAttribute("data-fade", "armed");
    await cards.first().scrollIntoViewIfNeeded();
    await expect(cards.first()).toHaveAttribute("data-fade", "in");
    await expect.poll(() => effectiveOpacity(page, "#resultados [data-fade]")).toEqual([1, 1, 1]);
  });

  test("los robotitos de agentes se pasan la tarea, Critic la aprueba y la escena dura menos de 5 s", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const robots = page.locator("#resultados .robots");
    await expect(robots).toHaveCount(1);
    await expect(robots).toHaveAttribute("aria-hidden", "true");
    // La tarjeta conserva su texto: la escena es decorativa.
    await expect(page.locator("#resultados .card").filter({ has: page.locator(".robots") })).toContainText(/agentes/i);
    await robots.scrollIntoViewIfNeeded();
    await expect(robots.locator("svg")).toHaveClass(/play/);
    const longest = await robots.evaluate((el) =>
      Math.max(
        ...el.getAnimations({ subtree: true }).map((a) => {
          const t = a.effect!.getComputedTiming();
          return Number(t.delay) + Number(t.activeDuration);
        }),
      ),
    );
    expect(longest).toBeLessThan(5000);
    await expect.poll(() => effectiveOpacity(page, "#resultados .robots-check"), { timeout: 7_000 }).toEqual([1]);
    await expect
      .poll(() => robots.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length))
      .toBe(0);
    // Al pasar el mouse, se repite.
    await robots.hover();
    await expect
      .poll(() => robots.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length))
      .toBeGreaterThan(0);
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
