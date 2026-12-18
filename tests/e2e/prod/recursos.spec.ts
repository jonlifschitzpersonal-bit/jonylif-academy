import { expect, test } from "@playwright/test";
import { privateDrafts } from "../helpers";

/**
 * DEV-17 en producción: R03 es el único recurso aprobado. La biblioteca y su ficha existen; el roadmap y cualquier
 * otra ficha responden 404 real y no exponen nada de los borradores.
 */
const ROUTES = ["/recursos/roadmap", "/recursos/cualquier-slug"];

test("la biblioteca muestra solo R03 y lleva a su ficha", async ({ page }) => {
  const res = await page.goto("/recursos");
  expect(res?.status()).toBe(200);
  const links = page.locator('main a[href^="/recursos/"]');
  expect(new Set(await links.evaluateAll((els) => els.map((e) => e.getAttribute("href"))))).toEqual(
    new Set(["/recursos/plantilla-agentes"]),
  );
  await links.first().click();
  await expect(page).toHaveURL(/\/recursos\/plantilla-agentes$/);
  await expect(page.locator("h1")).toHaveText("Plantilla para crear agentes de IA");
});

test("ficha de R03 con las descargas apagadas: versión, licencia y portada, sin enlace roto ni pedido de correo", async ({ page }) => {
  await page.goto("/recursos/plantilla-agentes");
  const main = page.locator("main");
  await expect(main).toContainText("1.0.0");
  await expect(main).toContainText("MIT para el código");
  await expect(main).not.toContainText(/en revisión|borrador/i);
  await expect(main.locator('a[href^="/descargas/"]')).toHaveCount(0);
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
  const cover = main.locator('img[src*="/covers/R03.svg"]').first();
  expect(await cover.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
});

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

test("las páginas públicas enlazan a la biblioteca desde el encabezado y el pie", async ({ page }) => {
  for (const path of ["/", "/curso/claude-code"]) {
    await page.goto(path);
    await expect(page.locator('header a[href="/recursos"]').first()).toBeAttached();
    await expect(page.locator('footer a[href="/recursos"]')).toHaveCount(1);
  }
});
