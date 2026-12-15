import { expect, test } from "@playwright/test";
import { privateDrafts } from "../helpers";

/**
 * DEV-06 en producción: hoy no hay recursos aprobados (proyección vacía), así que la biblioteca,
 * las fichas y el roadmap responden 404 real y no exponen nada de los borradores.
 */
const ROUTES = ["/recursos", "/recursos?q=kit&tema=Agentes", "/recursos/roadmap", "/recursos/cualquier-slug"];

for (const path of ROUTES) {
  test(`${path} responde 404 real con noindex`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    expect(res?.headers()["x-robots-tag"]).toMatch(/noindex/);
    await expect(page.locator("h1")).toHaveText("No encontramos esa página.");
    await expect(page.locator("form, input, select")).toHaveCount(0);
  });
}

const drafts = privateDrafts();

test.describe("borradores del catálogo privado", () => {
  test.skip(drafts === null, "catálogo privado no disponible (CI)");

  for (const [i, d] of (drafts ?? []).entries()) {
    test(`borrador ${i + 1}: su ruta es 404 y su título no aparece`, async ({ page, request }) => {
      const res = await request.get(`/recursos/${d.slug}`);
      expect(res.status()).toBe(404);
      expect(await res.text()).not.toContain(d.title);
      await page.goto("/");
      expect(await page.content()).not.toContain(d.title);
    });
  }
});

test("ninguna página publicada enlaza a la biblioteca mientras esté vacía", async ({ page }) => {
  for (const path of ["/", "/curso/claude-code"]) {
    await page.goto(path);
    await expect(page.locator('a[href^="/recursos"]')).toHaveCount(0);
  }
});
