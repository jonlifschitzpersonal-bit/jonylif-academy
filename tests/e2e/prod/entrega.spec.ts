import { expect, test } from "@playwright/test";

/**
 * DEV-11 en producción con la configuración por defecto: R00 en borrador, sin entrega aprobada ni almacenamiento.
 * La página de entrega y los archivos responden 404 real, privados y sin indexar, aun con una cookie inventada.
 */
const FORGED = `ja_r00=${"A".repeat(43)}`;

for (const path of ["/recursos/roadmap/gracias", "/recursos/roadmap/guia", "/recursos/roadmap/descarga"]) {
  test(`${path}: 404 real, no-store, noindex y sin Referer, también con una cookie inventada`, async ({ request }) => {
    for (const headers of [{}, { cookie: FORGED }]) {
      const res = await request.get(path, { headers, maxRedirects: 0 });
      expect(res.status()).toBe(404);
      const h = res.headers();
      expect(h["cache-control"]).toMatch(/no-store/);
      expect(h["x-robots-tag"]).toMatch(/noindex/);
      expect(h["referrer-policy"]).toBe("no-referrer");
      expect(h["content-type"] ?? "").not.toMatch(/pdf/);
      expect(h["set-cookie"]).toBeUndefined();
    }
  });
}

test("ninguna página enlaza a la guía ni a la descarga protegidas", async ({ page }) => {
  for (const path of ["/", "/curso/claude-code", "/ayuda"]) {
    await page.goto(path);
    await expect(page.locator('a[href^="/recursos/roadmap/"]')).toHaveCount(0);
  }
});
