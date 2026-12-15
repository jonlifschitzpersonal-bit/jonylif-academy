import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { CAPTURE_NOTICE_VERSION } from "../../../src/content/capture";

/** DEV-09 con la configuración por defecto (captación apagada): nada se puede solicitar y nada lo enlaza. */
test.describe("captación apagada (por defecto)", () => {
  test("la lista de espera responde 404 real y el curso sigue informativo, sin formulario ni enlace", async ({ page }) => {
    expect((await page.request.get("/curso/claude-code/lista-de-espera")).status()).toBe(404);
    await page.goto("/curso/claude-code");
    const block = page.locator("#lista-de-espera");
    await expect(block.getByRole("heading", { name: "Lista de espera en preparación" })).toBeVisible();
    await expect(page.locator('a[href*="lista-de-espera"]')).toHaveCount(0);
    await expect(page.locator("form")).toHaveCount(0);
  });

  test("la API rechaza con 503 aun con una solicitud válida, y solo admite POST", async ({ page, baseURL }) => {
    const r = await page.request.post("/api/intents", {
      headers: { origin: baseURL!, "content-type": "application/json", "idempotency-key": randomUUID() },
      data: { purpose: "waitlist_course", email: "apagada@example.test", marketing: false, notice_version: CAPTURE_NOTICE_VERSION },
    });
    expect(r.status()).toBe(503);
    expect(await r.json()).toEqual({ error: "unavailable" });
    expect((await page.request.get("/api/intents")).status()).toBe(405);
  });
});
