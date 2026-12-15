import { expect, test } from "@playwright/test";
import { buildHasAnalytics } from "../helpers";

/**
 * DEV-13 con la configuración por defecto (AN-02): analítica apagada. El navegador no envía ningún evento ni
 * carga código que lo haga, y la API no registra nada aunque el evento sea válido.
 */
test.describe("analítica apagada (por defecto)", () => {
  test("navegar el sitio no envía eventos ni pide nada a /api/events", async ({ page }) => {
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/events")) calls.push(r.url());
    });
    for (const path of ["/", "/curso/claude-code", "/ayuda", "/?utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    await page.getByRole("link", { name: "Formación" }).first().click();
    await page.waitForLoadState("networkidle");
    expect(calls).toEqual([]);
  });

  test("ningún script del inicio contiene el endpoint de eventos", async ({ page }) => {
    expect(await buildHasAnalytics(page)).toBe(false);
    expect(await page.locator("script[src]").count()).toBeGreaterThan(0);
  });

  test("la API responde 503 sin registrar y solo admite POST", async ({ page, baseURL }) => {
    const r = await page.request.post("/api/events", {
      headers: { origin: baseURL!, "content-type": "application/json" },
      data: { v: 1, name: "home_view", page: "home" },
    });
    expect(r.status()).toBe(503);
    expect(r.headers()["cache-control"]).toBe("no-store");
    expect((await page.request.get("/api/events")).status()).toBe(405);
  });
});
