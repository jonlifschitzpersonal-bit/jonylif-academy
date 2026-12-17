import { expect, test } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalOverflow } from "../helpers";

/** DEV-23: las tres direcciones de la landing en el laboratorio (solo `next dev`). */
const DIRECTIONS = ["a", "b", "c"] as const;
const SECTIONS = ["formacion", "metodologia", "resultados", "sobre-mi", "preguntas", "proximo-paso"];

test.describe.configure({ timeout: 90_000 });

for (const d of DIRECTIONS) {
  test.describe(`dirección ${d.toUpperCase()}`, () => {
    test("tiene las secciones, el ancla de «Sobre mí» y el selector marca la dirección", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/laboratorio/landing?d=${d}`);
      for (const id of SECTIONS) await expect(page.locator(`section#${id}`)).toHaveCount(1);
      await expect(page.getByRole("heading", { level: 2, name: "Hola, soy Jonathan." })).toHaveCount(1);
      await expect(page.locator(".ll-switch [aria-current='page']")).toHaveAttribute("href", `?d=${d}`);
      await expect(page.locator("[data-lab-marker]")).toHaveCount(1);
      // Los enlaces van a destinos reales del sitio.
      await expect(page.locator("#proximo-paso").getByRole("link", { name: /Ver la formación/ })).toHaveAttribute("href", "/curso/claude-code");
    });

    for (const width of [390, 1440]) {
      test(`axe WCAG A/AA y sin desborde a ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/laboratorio/landing?d=${d}`);
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(500);
        await expectNoHorizontalOverflow(page);
        await expectNoAxeViolations(page);
      });
    }

    test("con «reducir movimiento» y sin JavaScript todo se ve", async ({ browser }) => {
      for (const options of [{ reducedMotion: "reduce" as const }, { javaScriptEnabled: false }]) {
        const context = await browser.newContext({ ...options, viewport: { width: 1440, height: 900 } });
        const page = await context.newPage();
        await page.goto(`/laboratorio/landing?d=${d}`);
        for (const id of SECTIONS) {
          const section = page.locator(`section#${id}`);
          await section.scrollIntoViewIfNeeded();
          await expect(section.locator("h2")).toBeVisible();
          expect(await section.locator("h2").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
        }
        await context.close();
      }
    });
  });
}
