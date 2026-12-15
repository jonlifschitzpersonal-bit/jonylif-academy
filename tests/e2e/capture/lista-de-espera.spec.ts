import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page, type Request } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath, watchPage } from "../helpers";
import { CAPTURE_NOTICE_VERSION } from "../../../src/content/capture";
import { stateFor, withDb } from "./db";

/**
 * DEV-09 de punta a punta: build real con CAPTURE_ENABLED, PostgreSQL embebido y datos sintéticos.
 * Lo que la interfaz muestra se contrasta con lo que quedó en la base.
 */
const PATH = "/curso/claude-code/lista-de-espera";
const newEmail = () => `e2e-${randomUUID().slice(0, 8)}@example.test`;
/** Navega y espera a que el formulario esté hidratado (antes, el botón está deshabilitado a propósito). */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
}
const email = (page: Page) => page.getByLabel("Correo electrónico (obligatorio)");
const submit = (page: Page) => page.getByRole("button", { name: /Unirme a la lista de espera|Reintentar/ });
// Acotado al formulario: Next.js agrega su propio role="alert" (anunciador de rutas).
const formAlert = (page: Page) => page.locator("form").getByRole("alert");
const apiCalls = (page: Page) => {
  const calls: Request[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/intents")) calls.push(r);
  });
  return calls;
};

test.describe("lista de espera con backend real", () => {
  test("el curso enlaza al formulario; la página tiene un H1, pasos y casilla sin marcar", async ({ page, baseURL }) => {
    const watch = watchPage(page, baseURL!);
    await page.goto("/curso/claude-code");
    const cta = page.locator("#lista-de-espera").getByRole("link", { name: "Unirme a la lista de espera" });
    await expect(cta).toHaveAttribute("href", PATH);
    await cta.click();
    await expect(page).toHaveURL(PATH);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("Tu próximo paso empieza aquí.");
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("1. Solicitud");
    await expect(page.getByRole("checkbox", { name: /novedades de la academia/ })).not.toBeChecked();
    await expect(page.locator("input")).toHaveCount(2); // correo y casilla: sin nombre ni teléfono
    const res = await page.request.get(PATH);
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
    expect(watch.external).toEqual([]);
    expect(watch.consoleErrors).toEqual([]);
  });

  test("sin JavaScript hidratado no hay envío nativo: botón deshabilitado y método POST (el correo nunca va a la URL)", async ({
    page,
  }) => {
    const html = await (await page.request.get(PATH)).text();
    const form = /<form[^>]*>/.exec(html)?.[0] ?? "";
    expect(form).toContain('method="post"');
    expect(form).not.toContain("data-ready");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/);
  });

  test("correo inválido: error junto al campo, foco y ninguna llamada al servidor", async ({ page }) => {
    const calls = apiCalls(page);
    await open(page, PATH);
    await email(page).fill("ana@");
    await submit(page).click();
    await expect(email(page)).toBeFocused();
    await expect(email(page)).toHaveAttribute("aria-invalid", "true");
    await expect(email(page)).toHaveAccessibleDescription("Revisa el correo: debe tener la forma nombre@dominio.com.");
    await email(page).fill("");
    await submit(page).click();
    await expect(email(page)).toHaveAccessibleDescription("Escribe tu correo electrónico.");
    expect(calls).toHaveLength(0);
  });

  test("solicitud válida: «Revisa tu correo» solo tras el 202, y la base tiene una intención sin marketing", async ({ page }) => {
    const addr = newEmail();
    await open(page, PATH);
    await email(page).fill(`  ${addr.toUpperCase()} `);
    const response = page.waitForResponse("**/api/intents");
    await submit(page).click();
    expect((await response).status()).toBe(202);
    const heading = page.getByRole("heading", { name: "Revisa tu correo." });
    await expect(heading).toBeFocused();
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("2. Verificación");
    await expect(page.getByText("Recibimos tu solicitud. Revisa tu correo; si no llega, puedes solicitar otro enlace.")).toBeVisible();
    expect(page.url()).not.toContain("example");
    const storage = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(storage.toLowerCase()).not.toContain(addr);
    expect(await stateFor(addr)).toEqual({ contacts: 1, intents: 1, purpose_events: 1, marketing_events: 0, prefs: 0 });
  });

  test("doble clic: un solo envío y una sola alta", async ({ page }) => {
    const calls = apiCalls(page);
    const addr = newEmail();
    await open(page, PATH);
    await email(page).fill(addr);
    await submit(page).dblclick();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(await stateFor(addr)).toMatchObject({ intents: 1, purpose_events: 1 });
  });

  test("respuesta perdida tras procesarse: «Reintentar» usa la misma clave y no duplica", async ({ page }) => {
    const addr = newEmail();
    const keys: string[] = [];
    let first = true;
    await page.route("**/api/intents", async (route) => {
      keys.push(route.request().headers()["idempotency-key"]!);
      if (first) {
        first = false;
        await route.fetch(); // el servidor procesa el alta…
        await route.abort("connectionreset"); // …pero la respuesta no llega al navegador
        return;
      }
      await route.continue();
    });
    await open(page, PATH);
    await email(page).fill(addr);
    await submit(page).click();
    const alert = formAlert(page);
    await expect(alert).toHaveText("No pudimos procesar la solicitud. Inténtalo de nuevo.");
    await expect(alert).toBeFocused();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toHaveCount(0);
    await expect(email(page)).toHaveValue(addr); // se conserva en memoria para reintentar
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(await stateFor(addr)).toMatchObject({ contacts: 1, intents: 1, purpose_events: 1 });
  });

  test("sin conexión: mensaje propio, sin éxito, y al volver la conexión se completa", async ({ page, context }) => {
    const addr = newEmail();
    await open(page, PATH);
    await email(page).fill(addr);
    await context.setOffline(true);
    await submit(page).click();
    await expect(formAlert(page)).toHaveText("No hay conexión. Revisa tu conexión a internet e inténtalo de nuevo.");
    expect(await stateFor(addr)).toMatchObject({ intents: 0 });
    await context.setOffline(false);
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    expect(await stateFor(addr)).toMatchObject({ intents: 1 });
  });

  test("error real del servicio: no muestra éxito ni avanza el paso", async ({ page }) => {
    await page.route("**/api/intents", (route) =>
      route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) }),
    );
    await open(page, PATH);
    await email(page).fill(newEmail());
    await submit(page).click();
    await expect(formAlert(page)).toHaveText("El registro no está disponible en este momento. Inténtalo más tarde.");
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("1. Solicitud");
  });

  test("casilla de novedades (DEV-12): evidencia y preferencia pendiente, sin suscripción hasta su propia confirmación", async ({ page }) => {
    const addr = newEmail();
    await open(page, PATH);
    await email(page).fill(addr);
    await page.getByText(/También quiero recibir/).click(); // la etiqueta entera es clicable
    await expect(page.getByRole("checkbox", { name: /novedades/ })).toBeChecked();
    await submit(page).click();
    await expect(page.getByText(/Las novedades son aparte: te pediremos que las confirmes en otro correo/)).toBeVisible();
    expect(await stateFor(addr)).toEqual({ contacts: 1, intents: 1, purpose_events: 1, marketing_events: 1, prefs: 1 });
    const pref = await withDb(async (c) =>
      (await c.query(`select p.state from academy.marketing_preferences p join academy.contacts ct on ct.id = p.contact_id where ct.email_key = $1`, [addr])).rows,
    );
    expect(pref).toEqual([{ state: "pending" }]);
  });

  test("repetir con el mismo correo da la misma respuesta (no revela registro) y no duplica", async ({ page }) => {
    const addr = newEmail();
    for (let n = 0; n < 2; n++) {
      await open(page, PATH);
      await email(page).fill(addr);
      const response = page.waitForResponse("**/api/intents");
      await submit(page).click();
      const r = await response;
      expect(r.status()).toBe(202);
      expect(await r.json()).toEqual({ status: "accepted_pending" });
    }
    expect(await stateFor(addr)).toMatchObject({ contacts: 1, intents: 1, purpose_events: 1 });
  });

  test("«Corregir dirección» vuelve al formulario con el correo y una dirección nueva crea otra solicitud", async ({ page }) => {
    const wrong = newEmail();
    const right = newEmail();
    await open(page, PATH);
    await email(page).fill(wrong);
    await submit(page).click();
    await page.getByRole("button", { name: "Corregir dirección" }).click();
    await expect(email(page)).toBeFocused();
    await expect(email(page)).toHaveValue(wrong);
    await email(page).fill(right);
    await submit(page).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    expect(await stateFor(right)).toMatchObject({ intents: 1 });
  });

  test("límite por correo: al superarlo el formulario lo explica y no da de alta nada más", async ({ page, baseURL }) => {
    const addr = newEmail();
    for (let n = 0; n < 5; n++) {
      const r = await page.request.post("/api/intents", {
        headers: { origin: baseURL!, "content-type": "application/json", "idempotency-key": randomUUID() },
        data: { purpose: "waitlist_course", email: addr, marketing: n % 2 === 0, notice_version: CAPTURE_NOTICE_VERSION },
      });
      expect(r.status()).toBe(202);
    }
    await open(page, PATH);
    await email(page).fill(addr);
    await submit(page).click();
    await expect(formAlert(page)).toHaveText("Recibimos demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.");
    expect(await stateFor(addr)).toMatchObject({ intents: 1, purpose_events: 1, marketing_events: 3 });
  });

  test("API: origen ajeno, tipo incorrecto, roadmap sin publicar y métodos no permitidos", async ({ page, baseURL }) => {
    const body = { purpose: "waitlist_course", email: newEmail(), marketing: false, notice_version: CAPTURE_NOTICE_VERSION };
    const post = (headers: Record<string, string>, data: unknown = body) =>
      page.request.post("/api/intents", { headers: { "idempotency-key": randomUUID(), ...headers }, data });
    const ok = await post({ origin: baseURL!, "content-type": "application/json" });
    expect(ok.status()).toBe(202);
    expect(ok.headers()["cache-control"]).toBe("no-store");
    expect(await ok.text()).not.toContain("example.test");
    expect((await post({ origin: "https://otro.example", "content-type": "application/json" })).status()).toBe(403);
    expect((await post({ "content-type": "application/json" })).status()).toBe(403);
    expect((await post({ origin: baseURL!, "content-type": "text/plain" })).status()).toBe(415);
    expect((await post({ origin: baseURL!, "content-type": "application/json" }, { ...body, purpose: "roadmap_delivery" })).status()).toBe(
      503,
    );
    expect((await page.request.get("/api/intents")).status()).toBe(405);
    expect((await page.request.fetch("/api/intents", { method: "OPTIONS", headers: { origin: "https://otro.example" } })).headers()[
      "access-control-allow-origin"
    ]).toBeUndefined();
  });

  test("BE-19: el registro del servidor no contiene correos ni claves de idempotencia", async ({ page }) => {
    const addr = newEmail();
    let key = "";
    page.on("request", (r) => {
      if (r.url().endsWith("/api/intents")) key = r.headers()["idempotency-key"] ?? "";
    });
    await open(page, PATH);
    await email(page).fill(addr);
    await submit(page).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    const log = readFileSync("test-results/e2e-capture/server.log", "utf8");
    expect(key).not.toBe("");
    expect(log).not.toContain(key);
    expect(log).not.toMatch(/@example\.test/i);
  });

  for (const width of [390, 1440]) {
    test(`accesibilidad (axe) en formulario, error y pendiente a ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await open(page, PATH);
      await expectNoAxeViolations(page);
      await submit(page).click();
      await expectNoAxeViolations(page);
      await page.screenshot({ path: shotPath(`dev-09/lista-de-espera-error-${width}`), fullPage: true });
      await email(page).fill(newEmail());
      await submit(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
      await expectNoAxeViolations(page);
      await page.screenshot({ path: shotPath(`dev-09/lista-de-espera-pendiente-${width}`), fullPage: true });
    });
  }

  test("sin desbordes horizontales en los anchos del handoff", async ({ page }) => {
    await open(page, PATH);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoHorizontalOverflow(page);
    }
  });
});
