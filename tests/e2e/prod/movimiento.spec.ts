import { expect, type Page, test } from "@playwright/test";

/**
 * Movimiento de la portada sobre el build de producción: brillo y frase fija (DEV-20, ADR-0020). Desde DEV-23
 * (ADR-0025) las secciones que siguen a la frase están quietas: nada aparece ni se dibuja al bajar. Los gráficos son
 * ventanas quietas: reemplazan a la terminal animada y a los robotitos (DEV-24, ADR-0027).
 */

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
    for (const sel of [".enter", ".window", ".reveal-char"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
    const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
    expect(running).toBe(0);
    await expect(page.getByRole("button", { name: /animación/ })).toHaveCount(0);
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

  test("sin JavaScript las ventanas, la frase y los títulos se ven completos", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto("/");
    await page.waitForTimeout(3_000);
    for (const sel of [".window", ".reveal-char", "main h2"]) {
      const values = await effectiveOpacity(page, sel);
      expect(values.length, sel).toBeGreaterThan(0);
      expect(values.every((v) => v === 1), `${sel}: ${values.join(",")}`).toBe(true);
    }
    await context.close();
  });

  test("la cascada del hero: tres ventanas quietas, en orden y con descripción para lectores de pantalla", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    const windows = page.locator(".cascade .window");
    await expect(windows).toHaveCount(3);
    await expect(windows.locator(".window-bar")).toHaveText(["Abre un proyecto", "Pide una lectura", "Comprueba la respuesta"]);
    await expect(page.locator(".cascade").getByRole("img", { name: /.{20,}/ })).toHaveCount(3);
    const moving = await page.locator(".cascade").evaluate((el) => el.getAnimations({ subtree: true }).length);
    expect(moving).toBe(0);
    // En celular van una debajo de la otra, sin taparse.
    await page.setViewportSize({ width: 390, height: 844 });
    const boxes = await windows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })));
    expect(boxes[1]!.top).toBeGreaterThanOrEqual(boxes[0]!.bottom);
    expect(boxes[2]!.top).toBeGreaterThanOrEqual(boxes[1]!.bottom);
  });

  test("el título del hero conserva su nombre y la frase fija se lee entera", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: HERO_TITLE })).toBeVisible();
    // Las letras sueltas van ocultas para lectores; el texto entero, en el título y en el párrafo.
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

  test("después de la frase nada aparece ni se mueve al bajar: cada sección ya está entera", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    // Solo la frase fija se revela con el scroll; no hay entradas, dibujos ni pasos que avancen.
    await expect(page.locator('[data-reveal="scroll"]')).toHaveCount(1);
    await expect(page.locator('.statement [data-reveal="scroll"]')).toHaveCount(1);
    await expect(page.locator("[data-fade], [data-draw], [data-zoom], [data-count], .method")).toHaveCount(0);
    for (const id of ["formacion", "programa", "metodologia", "resultados", "sobre-mi", "preguntas", "proximo-paso"]) {
      const section = page.locator(`main section#${id}`);
      // Antes de llegar, ya está en su estado final.
      expect(await effectiveOpacity(page, `#${id} h2`), id).toEqual([1]);
      await section.evaluate((el) => el.scrollIntoView({ block: "start" }));
      const running = await section.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
      expect(running, id).toBe(0);
    }
  });

  test("las ventanas del curso acompañan sin repetir el texto: decorativas y quietas", async ({ page }) => {
    await page.goto("/curso/claude-code");
    for (const id of ["resultados", "incluye"]) {
      const windows = page.locator(`#${id} .card .window`);
      await expect(windows, id).toHaveCount(3);
      for (const w of await windows.all()) await expect(w).toHaveAttribute("aria-hidden", "true");
      const moving = await page.locator(`#${id}`).evaluate((el) => el.getAnimations({ subtree: true }).length);
      expect(moving, id).toBe(0);
    }
  });
});
