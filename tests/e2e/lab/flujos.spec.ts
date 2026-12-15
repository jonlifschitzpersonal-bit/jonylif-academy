import { expect, test, type Page } from "@playwright/test";
import { expectNoAxeViolations, expectNoHorizontalOverflow, shotPath, WIDTHS } from "../helpers";

/** Estados del formulario de solicitud (DEV-09) con transporte simulado del laboratorio: sin red ni datos. */
const PATH = "/laboratorio/flujos";
/** Navega y espera a que el formulario esté hidratado (antes, el botón está deshabilitado a propósito). */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
}
const email = (page: Page) => page.getByLabel("Correo electrónico (obligatorio)");
const formAlert = (page: Page) => page.locator("form").getByRole("alert");
const calls = (page: Page) => page.getByTestId("lab-calls");
const scenario = (page: Page, value: string) => page.getByLabel("Escenario (solo laboratorio)").selectOption(value);

test.describe("formulario de solicitud (laboratorio)", () => {
  test("carga: botón bloqueado con aria-busy y un solo envío", async ({ page }) => {
    await open(page, PATH);
    await scenario(page, "slow");
    await email(page).fill("carga@example.test");
    const button = page.getByRole("button", { name: "Unirme a la lista de espera" });
    await button.click();
    const busy = page.getByRole("button", { name: "Enviando…" });
    await expect(busy).toBeDisabled();
    await expect(page.locator("form")).toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("status")).toHaveText("Enviando la solicitud…");
    await page.screenshot({ path: shotPath("dev-09/lab-carga-390"), fullPage: false });
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible({ timeout: 6000 });
    await expect(calls(page)).toHaveText("Envíos: 1 · claves distintas: 1");
  });

  test("reintento conserva la clave; cambiar el contenido la renueva", async ({ page }) => {
    await open(page, PATH);
    await scenario(page, "service_error");
    await email(page).fill("reintento@example.test");
    await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
    await expect(formAlert(page)).toHaveText("No pudimos procesar la solicitud. Inténtalo de nuevo.");
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(calls(page)).toHaveText("Envíos: 2 · claves distintas: 1");
    await page.getByRole("checkbox", { name: /novedades/ }).check();
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(calls(page)).toHaveText("Envíos: 3 · claves distintas: 2");
  });

  const cases: [string, string][] = [
    ["offline", "No hay conexión. Revisa tu conexión a internet e inténtalo de nuevo."],
    ["rate_limited", "Recibimos demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo."],
    ["unavailable", "El registro no está disponible en este momento. Inténtalo más tarde."],
    ["notice_outdated", "El aviso de esta página cambió. Recarga la página para ver la versión vigente."],
  ];
  for (const [value, text] of cases) {
    test(`estado ${value}: mensaje propio, foco en el aviso y sin éxito`, async ({ page }) => {
      await open(page, PATH);
      await scenario(page, value);
      await email(page).fill("estado@example.test");
      await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
      await expect(formAlert(page)).toHaveText(text);
      await expect(formAlert(page)).toBeFocused();
      await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toHaveCount(0);
    });
  }

  test("el servidor rechaza el correo: error junto al campo y foco", async ({ page }) => {
    await open(page, PATH);
    await scenario(page, "server_validation");
    await email(page).fill("valido@example.test");
    await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
    await expect(email(page)).toBeFocused();
    await expect(email(page)).toHaveAttribute("aria-invalid", "true");
    await expect(email(page)).toHaveAccessibleDescription(/no admitimos direcciones con comillas/);
  });

  test("roadmap: formulario claro dentro de la sección oscura, accesible y sin desbordes", async ({ page }) => {
    await page.goto("/laboratorio/recursos/roadmap");
    await expect(page.locator("#obtener form")).toHaveCount(0); // sin captación: panel informativo
    await open(page, "/laboratorio/recursos/roadmap?formulario=1");
    await expect(page.locator("#obtener").getByRole("heading", { name: "Obtener la guía gratuita" })).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await expectNoHorizontalOverflow(page);
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await expectNoAxeViolations(page);
    await page.locator("#obtener").screenshot({ path: shotPath("dev-09/lab-roadmap-formulario-390") });
    await page.getByLabel("Correo electrónico (obligatorio)").fill("guia@example.test");
    await page.getByRole("button", { name: "Obtener la guía gratuita" }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeFocused();
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator("#obtener").screenshot({ path: shotPath("dev-09/lab-roadmap-pendiente-1440") });
  });
});
