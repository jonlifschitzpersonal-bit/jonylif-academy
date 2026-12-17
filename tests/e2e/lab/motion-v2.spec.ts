import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalOverflow, shotPath } from "../helpers";

/**
 * Prototipo de Motion Design V2 (DEV-22, ADR-0024) en /laboratorio/motion-v2 (solo `next dev`).
 * Cubre: reposo visible (sin JS y con «reducir movimiento»), escenas fijas solo en escritorio, demos que siguen al
 * scroll y a los botones con anuncio, repetición en menos de 5 s, cifras con el valor final para lectores, FAQ con
 * teclado, móvil sin desborde ni escenas fijas, axe y limpieza al navegar.
 */

const URL = "/laboratorio/motion-v2";

async function ready(page: Page) {
  await page.goto(URL);
  await expect(page.locator("#demo-aplicaciones")).toHaveAttribute("data-scene", /desktop|mobile|reduced/);
  await page.evaluate(() => document.fonts.ready);
}

/** Lleva la escena a una fracción de su recorrido (escritorio: del borde superior al inferior). */
async function scrollScene(page: Page, scene: Locator, fraction: number) {
  await scene.evaluate((el, f) => {
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top + f * ((el as HTMLElement).offsetHeight - window.innerHeight));
  }, fraction);
  await page.waitForTimeout(400);
}

const step = (scene: Locator) => scene.locator(".mv2-demo-visual").getAttribute("data-step");

test.describe("Motion Design V2 · prototipo (next dev, solo local)", () => {
  test.describe.configure({ timeout: 90_000 });

  test("con «reducir movimiento» todo queda en su estado final, sin escenas fijas ni animaciones", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await ready(page);
    await expect(page.locator(".mv2-program")).toHaveAttribute("data-scene", "reduced");
    expect(await page.locator(".mv2-demo-visual").evaluateAll((els) => els.map((e) => e.getAttribute("data-step")))).toEqual(["3", "4", "4"]);
    await expect(page.locator(".mv2-method-visual .mv2-mv")).toHaveAttribute("data-stage", "3");
    // Las escenas no se estiran a dos pantallas.
    for (const sel of [".mv2-program", "#demo-aplicaciones", "#demo-agentes", "#demo-automatizaciones"]) {
      expect(await page.locator(sel).evaluate((el) => (el as HTMLElement).offsetHeight), sel).toBeLessThan(900);
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    const after = await page.evaluate(() => ({
      running: document.getAnimations().filter((a) => a.playState === "running").length,
      layers: [...document.querySelectorAll(".mv2-program-art svg > g")].map((g) => g.getAttribute("transform")),
      counts: [...document.querySelectorAll("[data-count]")].map((e) => e.textContent),
    }));
    expect(after.running).toBe(0);
    expect(after.layers).toEqual(["translate(310 321)", "translate(310 273)", "translate(310 197)"]);
    expect(after.counts).toEqual(["+65K", "+19K", "+10K"]);
    await context.close();
  });

  test("sin JavaScript se ve todo y los botones de las demos no aparecen", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(URL);
    expect(await page.locator(".mv2-demo-visual").evaluateAll((els) => els.map((e) => e.getAttribute("data-step")))).toEqual(["3", "4", "4"]);
    await expect(page.locator(".mv2-program")).not.toHaveAttribute("data-scene", /.*/);
    for (const controls of await page.locator(".mv2-demo-controls").all()) {
      expect(await controls.evaluate((el) => getComputedStyle(el).visibility)).toBe("hidden");
    }
    await expect(page.getByRole("link", { name: /Conoce el programa/ })).toBeVisible();
    await expect(page.locator("#proximo-paso").getByRole("link", { name: /Ver la formación/ })).toBeVisible();
    await expect(page.locator(".mv2-instructor dd .sr-only").first()).toHaveText("+65K");
    await context.close();
  });

  test("escritorio: las escenas quedan fijas y los pasos siguen al scroll", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    const program = page.locator(".mv2-program");
    await expect(program).toHaveAttribute("data-scene", "desktop");
    expect(await program.locator(".mv2-program-stage").evaluate((el) => getComputedStyle(el).position)).toBe("sticky");

    // Formación: a mitad del recorrido se marca una cifra y los bloques están separados; al final, rearmados.
    await scrollScene(page, program, 0.45);
    await expect(program.locator(".stats > div[data-on]")).toHaveCount(1);
    await scrollScene(page, program, 1);
    await expect(program.locator(".stats > div[data-on]")).toHaveCount(0);

    const apps = page.locator("#demo-aplicaciones");
    await scrollScene(page, apps, 0);
    expect(await step(apps)).toBe("0");
    await scrollScene(page, apps, 1);
    expect(await step(apps)).toBe("3");
    await expect(apps.getByText("Confirmada: día 16, 09:30 (ejemplo).")).toBeVisible();

    const agents = page.locator("#demo-agentes");
    await scrollScene(page, agents, 0.68);
    expect(await step(agents)).toBe("3");
    expect(await agents.locator(".mv2-agents-issue").evaluate((el) => getComputedStyle(el).opacity)).not.toBe("0");
    await expect(agents.locator('[aria-current="step"]')).toContainText("Critic");

    const flow = page.locator("#demo-automatizaciones");
    await scrollScene(page, flow, 1);
    expect(await step(flow)).toBe("4");
    await expect(flow.locator(".mv2-flow-control")).toContainText("Control: correcto");
  });

  test("las demos se manejan con botones y teclado, y cada cambio se anuncia", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    const apps = page.locator("#demo-aplicaciones");
    const live = apps.locator('[aria-live="polite"]');
    await scrollScene(page, apps, 1);

    await apps.getByRole("button", { name: "Paso anterior" }).click();
    expect(await step(apps)).toBe("2");
    await expect(live).toHaveText(/^Paso 3 de 4: Validación\./);
    // Desde ahí manda la persona: el scroll ya no cambia el paso.
    await scrollScene(page, apps, 0);
    expect(await step(apps)).toBe("2");

    await apps.getByRole("button", { name: "Paso siguiente" }).focus();
    await page.keyboard.press("Enter");
    expect(await step(apps)).toBe("3");
    await expect(apps.getByRole("button", { name: "Paso siguiente" })).toBeDisabled();

    // La mini aplicación: elegir otro día pide el horario y confirmar sin él avisa del error.
    await apps.getByRole("button", { name: "18", exact: true }).click();
    await expect(apps.getByRole("button", { name: "18", exact: true })).toHaveAttribute("aria-pressed", "true");
    await apps.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(apps.getByText("Elige un horario antes de confirmar.")).toBeVisible();
    await expect(live).toContainText("falta el horario");
    await apps.getByRole("button", { name: "10:00" }).click();
    await apps.getByRole("button", { name: "Confirmar reserva" }).click();
    await expect(apps.getByText("Confirmada: día 18, 10:00 (ejemplo).")).toBeVisible();
    await expect(live).toContainText("No se guardó nada");
  });

  test("«Repetir» recorre todos los pasos en menos de 5 s y termina (sin bucle)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    const agents = page.locator("#demo-agentes");
    await scrollScene(page, agents, 1);
    // Se mide en la página, del primer paso al último: el tiempo del clic y del sondeo del test no es parte de la demo.
    await agents.evaluate((el) => {
      const visual = el.querySelector(".mv2-demo-visual")!;
      const w = window as unknown as { replayTimes: Record<string, number> };
      w.replayTimes = {};
      new MutationObserver(() => {
        const s = visual.getAttribute("data-step")!;
        w.replayTimes[s] ??= performance.now();
      }).observe(visual, { attributes: true, attributeFilter: ["data-step"] });
    });
    await agents.getByRole("button", { name: "Repetir" }).click();
    await expect.poll(() => step(agents), { timeout: 8_000 }).toBe("4");
    const times = await page.evaluate(() => (window as unknown as { replayTimes: Record<string, number> }).replayTimes);
    expect(Object.keys(times).sort()).toEqual(["0", "1", "2", "3", "4"]);
    expect(times["4"]! - times["0"]!).toBeLessThan(5_000);
    await page.waitForTimeout(1_500);
    expect(await step(agents)).toBe("4");
    await expect(agents.locator('[aria-live="polite"]')).toHaveText(/^Paso 5 de 5: Aprobado\./);
  });

  test("las cifras del instructor suben una vez y los lectores leen siempre el valor final", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    const stats = page.locator(".mv2-instructor .stats");
    await expect(stats.locator("dd .sr-only")).toHaveText(["+65K", "+19K", "+10K"]);
    await expect(stats.locator("[data-count]").first()).toHaveAttribute("aria-hidden", "true");
    await stats.scrollIntoViewIfNeeded();
    await expect(stats.locator("[data-count]")).toHaveText(["+65K", "+19K", "+10K"], { timeout: 5_000 });
  });

  test("FAQ: abre y cierra con el teclado", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    const first = page.locator(".mv2-faq details").first();
    await first.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(first).toHaveAttribute("open", "");
    await page.keyboard.press("Enter");
    await expect(first).not.toHaveAttribute("open", /.*/);
  });

  test("móvil: sin desborde, sin escenas fijas y cada paso de la metodología con su visual", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await ready(page);
    await expect(page.locator("#demo-aplicaciones")).toHaveAttribute("data-scene", "mobile");
    expect(await page.locator("#demo-aplicaciones .mv2-demo-stage").evaluate((el) => getComputedStyle(el).position)).not.toBe("sticky");
    await expect(page.locator(".mv2-method-visual")).toBeHidden();
    await expect(page.locator(".mv2-method-inline")).toHaveCount(4);
    await expect(page.locator(".mv2-method-inline").first()).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: shotPath("lab-motion-v2-390"), fullPage: true });
  });

  for (const width of [390, 1440]) {
    test(`axe WCAG A/AA a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await ready(page);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(800);
      await expectNoAxeViolations(page);
    });
  }

  test("al salir y volver no quedan errores en la consola", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await ready(page);
    await page.evaluate(() => window.scrollTo(0, 6000));
    await page.waitForTimeout(400);
    await page.locator("#proximo-paso").getByRole("link", { name: /Ver la formación/ }).click();
    await expect(page).toHaveURL(/\/curso\/claude-code$/);
    await page.goBack();
    await expect(page.locator("#demo-aplicaciones")).toHaveAttribute("data-scene", "desktop");
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    expect(errors).toEqual([]);
  });
});
