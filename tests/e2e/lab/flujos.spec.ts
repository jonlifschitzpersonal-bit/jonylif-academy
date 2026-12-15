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
    // Acotado al formulario: `next dev` agrega su propio role="status" («Compiling…»).
    await expect(page.locator("form").getByRole("status")).toHaveText("Enviando la solicitud…");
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

/** DEV-10: pantalla de confirmación y recuperación con transporte simulado (sin red, token sintético). */
test.describe("confirmación y recuperación (laboratorio)", () => {
  const CONFIRM = "/laboratorio/flujos/confirmar";
  const confirmScenario = (page: Page, value: string) =>
    page.getByLabel("Escenario de confirmación (solo laboratorio)").selectOption(value);

  test("cada respuesta del servidor tiene su estado; solo un 200 muestra «confirmado»", async ({ page }) => {
    await page.goto(CONFIRM);
    const button = page.getByRole("button", { name: "Confirmar mi correo" });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");

    for (const [value, text] of [
      ["service_error", "No pudimos confirmar tu correo. Inténtalo de nuevo."],
      ["offline", "No hay conexión. Revisa tu conexión a internet e inténtalo de nuevo."],
      ["rate_limited", "Recibimos demasiados intentos. Espera unos minutos e inténtalo de nuevo."],
      ["unavailable", "La confirmación no está disponible en este momento. Inténtalo más tarde."],
    ] as const) {
      await confirmScenario(page, value);
      await page.getByRole("button", { name: "Confirmar mi correo" }).click();
      const alert = page.locator(".flow-panel").getByRole("alert");
      await expect(alert).toHaveText(text);
      await expect(alert).toBeFocused();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirma tu correo.");
    }
    await confirmScenario(page, "invalid");
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    await confirmScenario(page, "missing");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
  });

  test("roadmap: con acceso abierto pasa a la entrega; sin acceso (revocado) no promete la guía (DEV-11)", async ({ page }) => {
    await page.goto(`${CONFIRM}?p=roadmap`);
    await confirmScenario(page, "delivery_authorized");
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    // En producción la pantalla se reemplaza por /recursos/roadmap/gracias; el laboratorio se queda aquí.
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveText("Preparando tu guía…");
    await expect(h1).toBeFocused();
    await expect(page.getByRole("link", { name: "Ir a mi guía" })).toHaveAttribute("href", "/recursos/roadmap/gracias");
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("3. Entrega");

    await confirmScenario(page, "delivery_not_available");
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(h1).toHaveText("Confirmamos tu correo.");
    await expect(page.getByText("La guía no está disponible en este momento.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("2. Verificación");
    await expect(page.getByText(/Tu guía está lista/)).toHaveCount(0);
  });

  test("recuperación: respuesta neutral y errores anunciados", async ({ page }) => {
    await page.goto(CONFIRM);
    const form = page.locator('form[data-ready="true"]');
    await expect(form).toHaveCount(1);
    await form.getByLabel("Correo electrónico (obligatorio)").fill("sin-arroba");
    await form.getByRole("button", { name: "Solicitar otro enlace" }).click();
    await expect(form.getByText("Revisa el correo: debe tener la forma nombre@dominio.com.")).toBeVisible();
    await scenario(page, "rate_limited");
    await form.getByLabel("Correo electrónico (obligatorio)").fill("recupera@example.test");
    await form.getByRole("button", { name: "Solicitar otro enlace" }).click();
    await expect(form.getByRole("alert")).toHaveText("Recibimos demasiadas solicitudes. Espera unos minutos e inténtalo de nuevo.");
    await scenario(page, "ok");
    await form.getByRole("button", { name: "Solicitar otro enlace" }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeFocused();
    await expect(page.getByText("Si existe una solicitud con esa dirección, recibirás un enlace nuevo en unos minutos.")).toBeVisible();
  });
});

test.describe("entrega del roadmap (laboratorio, DEV-11)", () => {
  const PAGE = "/laboratorio/flujos/entrega";
  const h1 = (page: Page) => page.getByRole("heading", { level: 1 });

  test("lista: guía y PDF son enlaces simples a las rutas protegidas, con paso 3 y sin éxito falso", async ({ page }) => {
    await page.goto(`${PAGE}?estado=lista`);
    await expect(h1(page)).toHaveText("Tu guía está lista.");
    const guide = page.getByRole("link", { name: "Abrir mi guía digital" });
    await expect(guide).toHaveAttribute("href", "/recursos/roadmap/guia");
    await expect(page.getByRole("link", { name: /Descargar PDF/ })).toHaveAttribute("href", "/recursos/roadmap/descarga");
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("3. Entrega");
    await expect(page.locator(".flow-panel").getByRole("alert")).toHaveCount(0);
  });

  test("error de archivo: aviso anunciado sin ocultar el acceso; otros estados no muestran la guía", async ({ page }) => {
    await page.goto(`${PAGE}?estado=error-archivo`);
    await expect(page.locator(".flow-panel").getByRole("alert")).toHaveText(/No pudimos entregar el archivo/);
    for (const [estado, title] of [
      ["sin-acceso", "Necesitas un enlace nuevo."],
      ["sin-acceso-cerrado", "Necesitas un enlace nuevo."],
      ["denegado", "La guía no está disponible."],
      ["servicio", "No pudimos comprobar tu acceso."],
    ] as const) {
      await page.goto(`${PAGE}?estado=${estado}`);
      await expect(h1(page)).toHaveText(title);
      await expect(page.getByRole("link", { name: "Abrir mi guía digital" })).toHaveCount(0);
      await expect(page.getByText(/Tu guía está lista/)).toHaveCount(0);
    }
    await page.goto(`${PAGE}?estado=sin-acceso`);
    await expect(page.getByRole("link", { name: "Solicitar otro enlace" })).toHaveAttribute("href", "/recursos/roadmap?recuperar=1");
    await page.goto(`${PAGE}?estado=sin-acceso-cerrado`);
    await expect(page.getByRole("link", { name: "Solicitar otro enlace" })).toHaveCount(0);
  });

  for (const width of [390, 1440] as const) {
    test(`estados a ${width}px: sin desborde ni violaciones axe`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const estado of ["lista", "error-archivo", "sin-acceso", "denegado", "servicio"]) {
        await page.goto(`${PAGE}?estado=${estado}`);
        await expect(page.locator(`[data-phase]`)).toHaveCount(1);
        await expectNoHorizontalOverflow(page);
        await expectNoAxeViolations(page);
        if (estado === "lista" || estado === "sin-acceso") {
          await page.locator(".flow-panel").screenshot({ path: shotPath(`dev-11/entrega-${estado}-${width}`) });
        }
      }
    });
  }
});
