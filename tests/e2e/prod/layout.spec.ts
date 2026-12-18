import { expect, test } from "@playwright/test";
import { LINKS_NOT_TABBABLE, WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath, watchPage } from "../helpers";

const PAGES = [
  { path: "/", name: "inicio", status: 200 },
  { path: "/curso/claude-code", name: "curso", status: 200 },
  { path: "/ayuda", name: "ayuda", status: 200 },
  { path: "/privacidad", name: "privacidad", status: 200 },
  { path: "/terminos", name: "terminos", status: 200 },
  { path: "/no-existe", name: "404", status: 404 },
] as const;

for (const p of PAGES) {
  test.describe(`${p.name} (build de producción)`, () => {
    test(`HTTP ${p.status}, un solo H1 y sin pedidos a terceros ni errores de consola`, async ({ page, baseURL }) => {
      const watch = watchPage(page, baseURL!);
      const res = await page.goto(p.path);
      expect(res?.status()).toBe(p.status);
      await expect(page.locator("h1")).toHaveCount(1);
      await page.evaluate(() => document.fonts.ready);
      expect(watch.external, "pedidos a otros orígenes").toEqual([]);
      // El 404 de Next registra el recurso fallido en consola; es el comportamiento esperado de la página.
      const errors = watch.consoleErrors.filter((e) => !/status of 404/.test(e));
      expect(errors).toEqual([]);
    });

    for (const width of WIDTHS) {
      test(`sin overflow horizontal a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(p.path);
        await page.evaluate(() => document.fonts.ready);
        await expectNoHorizontalOverflow(page);
        await expect(page.getByRole("link", { name: "jonylif academy, inicio" })).toBeVisible();
        await expect(page.locator("footer")).toBeVisible();
        if (width === 390 || width === 1440) {
          await page.screenshot({ path: shotPath(`prod-${p.name}-${width}`), fullPage: true });
        }
      });
    }

    for (const width of [390, 1440]) {
      test(`axe WCAG A/AA a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(p.path);
        await expectNoAxeViolations(page);
      });
    }
  });
}

test("skip link: primer Tab, visible y lleva el foco al contenido", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", LINKS_NOT_TABBABLE);
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Saltar al contenido" });
  await expect(skip).toBeFocused();
  const box = await skip.boundingBox();
  expect(box && box.y >= 0).toBeTruthy();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
});

test("fuentes de marca cargadas desde el propio origen", async ({ page }) => {
  await page.goto("/");
  const families = await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([
      document.fonts.load('400 32px "Instrument Serif"'),
      document.fonts.load('400 16px "Inter"'),
    ]);
    return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family);
  });
  expect(families.join(",")).toMatch(/Instrument Serif/);
  expect(families.join(",")).toMatch(/Inter/);
  const h1Font = await page.locator("h1").evaluate((el) => getComputedStyle(el).fontFamily);
  expect(h1Font).toMatch(/Instrument Serif/);
});

test("el header solo muestra destinos operativos: Formación, Recursos gratuitos y Sobre mí, sin CTA de lista de espera", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link")).toHaveText(["Formación", "Recursos gratuitos", "Sobre mí"]);
  await expect(page.getByRole("link", { name: /lista de espera/i })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Recursos gratuitos" })).toHaveAttribute("href", "/recursos");
});
