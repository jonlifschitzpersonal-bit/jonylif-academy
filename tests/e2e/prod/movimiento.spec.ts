import { expect, type Locator, type Page, test } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalOverflow } from "../helpers";

/**
 * Movimiento de la portada (DEV-19, ADR-0019), escena de scroll (DEV-20, ADR-0020) y Motion Design V2 (DEV-22,
 * ADR-0024), sobre el build de producción. Las pruebas de V2 vienen del prototipo del laboratorio, ya retirado.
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
    for (const sel of [".enter", ".t-line", ".method-title", ".reveal-char", ".mv2-agents-check"]) {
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
    for (const sel of [".t-line", ".reveal-char", ".mv2-agents-check"]) {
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

  test("los robotitos del curso se pasan la tarea, Critic la aprueba y la escena dura menos de 5 s", async ({ page }) => {
    // En la portada, los robotitos viven ahora en la demo de agentes (DEV-22); la tarjeta animada sigue en el curso.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/curso/claude-code");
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
});

/* ---------- Motion Design V2 (DEV-22, ADR-0024) ---------- */

async function ready(page: Page) {
  await page.goto("/");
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

test.describe("Motion Design V2 de la portada", () => {
  test.describe.configure({ timeout: 60_000 });

  test("con «reducir movimiento» cada escena queda en su estado final, sin alturas extra", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await ready(page);
    await expect(page.locator(".mv2-program")).toHaveAttribute("data-scene", "reduced");
    expect(await page.locator(".mv2-demo-visual").evaluateAll((els) => els.map((e) => e.getAttribute("data-step")))).toEqual(["3", "4", "4"]);
    await expect(page.locator(".mv2-method-visual .mv2-mv")).toHaveAttribute("data-stage", "3");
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
    await page.goto("/");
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

    // Formación: a mitad del recorrido se marca una cifra; al final, ninguna.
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

    // Metodología: la interfaz cambia con el paso que está a la vista.
    const method = page.locator(".mv2-method");
    await method.locator(".mv2-method-step").first().evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4));
    await expect(method.locator(".mv2-method-visual .mv2-mv")).toHaveAttribute("data-stage", "0");
    await method.locator(".mv2-method-step").nth(3).evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.4));
    await expect(method.locator(".mv2-method-visual .mv2-mv")).toHaveAttribute("data-stage", "3");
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
  });

  for (const width of [390, 1440]) {
    test(`axe WCAG A/AA con las escenas recorridas, a ${width}px`, async ({ page }) => {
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
