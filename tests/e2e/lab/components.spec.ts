import { expect, test } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath } from "../helpers";

const LAB = "/laboratorio";

test.describe("laboratorio de componentes (next dev, solo local)", () => {
  for (const width of WIDTHS) {
    test(`sin overflow horizontal a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(LAB);
      await page.evaluate(() => document.fonts.ready);
      await expectNoHorizontalOverflow(page);
      if (width === 390 || width === 1440) {
        await page.screenshot({ path: shotPath(`lab-${width}`), fullPage: true });
      }
    });
  }

  for (const width of [390, 1440]) {
    test(`axe WCAG A/AA (incluye contraste en claro y oscuro) a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(LAB);
      await expectNoAxeViolations(page);
    });
  }

  test("menú mobile: aria-expanded, Escape y retorno del foco", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto(LAB);
    const header = page.getByTestId("demo-header");
    const toggle = header.getByRole("button", { name: "Menú" });
    const nav = header.getByRole("navigation", { name: "Principal" });

    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();

    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Formación (demo)" })).toBeVisible();
    await header.screenshot({ path: shotPath("lab-menu-abierto-390") });

    await nav.getByRole("link", { name: "Formación (demo)" }).focus();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();
    await expect(toggle).toBeFocused();
  });

  test("desktop: navegación visible, sin botón de menú y con aria-current en la ruta actual", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LAB);
    const header = page.getByTestId("demo-header");
    await expect(header.getByRole("button", { name: "Menú" })).toBeHidden();
    await expect(header.getByRole("link", { name: "Laboratorio" })).toHaveAttribute("aria-current", "page");
    await expect(header.getByRole("link", { name: "Recursos (demo)" })).not.toHaveAttribute("aria-current", /.*/);
  });

  test("acordeón: Enter y Espacio abren y cierran", async ({ page }) => {
    await page.goto(LAB);
    const details = page.locator("details#acc-1");
    const summary = details.locator("summary");
    await expect(details).not.toHaveAttribute("open", /.*/);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(details).toHaveAttribute("open", "");
    await page.keyboard.press("Space");
    await expect(details).not.toHaveAttribute("open", /.*/);
    await expect(page.locator("details#acc-2")).toHaveAttribute("open", "");
  });

  test("botón en carga: deshabilitado, aria-busy y sin doble acción", async ({ page }) => {
    await page.goto(LAB);
    const btn = page.getByRole("button", { name: "Enviar (demo)" });
    await btn.click();
    const busy = page.getByRole("button", { name: "Enviando…" });
    await expect(busy).toBeDisabled();
    await expect(busy).toHaveAttribute("aria-busy", "true");
    await busy.click({ force: true });
    await expect(page.getByTestId("click-count")).toHaveText("Acciones registradas: 1");
  });

  test("foco visible: contorno de 3px en botones y enlaces", async ({ page, browserName }) => {
    await page.goto(LAB);
    const btn = page.getByRole("button", { name: "Acción", exact: true }).first();
    await btn.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    const outline = await btn.evaluate((el) => {
      const s = getComputedStyle(el);
      return `${s.outlineStyle} ${s.outlineWidth}`;
    });
    // Firefox informa 2.5px para cualquier contorno de 3px (comprobado con HTML mínimo en DEV-14): es del motor.
    expect(outline).toBe(browserName === "firefox" ? "solid 2.5px" : "solid 3px");
  });

  test("reduced motion: sin transiciones", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(LAB);
    const duration = await page
      .getByRole("button", { name: "Acción", exact: true })
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(duration.split(",").every((d) => d.trim() === "0s")).toBe(true);
  });

  test("Stats: la etiqueta precede al valor en el árbol accesible", async ({ page }) => {
    await page.goto(LAB);
    const first = page.locator("dl.stats > div").first();
    await expect(first.locator("dt")).toHaveText("niveles (demo)");
    await expect(first.locator("dd")).toHaveText("4");
  });
});

test("el eyebrow del hero conserva el tamaño de eyebrow (no hereda el del texto del hero)", async ({ page }) => {
  await page.goto(LAB);
  const sizes = await page.locator(".eyebrow").evaluateAll((els) => els.map((el) => getComputedStyle(el).fontSize));
  expect(new Set(sizes)).toEqual(new Set(["14px"]));
});
