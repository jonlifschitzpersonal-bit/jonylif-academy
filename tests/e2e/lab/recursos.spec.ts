import { expect, test } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath } from "../helpers";

/** DEV-06 en el laboratorio (next dev) con fixtures ficticios: biblioteca, ficha y roadmap. */
const LIB = "/laboratorio/recursos";
const cards = (page: import("@playwright/test").Page) => page.locator("#biblioteca .resource-card");

test.describe("biblioteca", () => {
  test("lista, destacado, contador y un único enlace por tarjeta", async ({ page }) => {
    await page.goto(LIB);
    await expect(page.locator("h1")).toHaveText("Recursos gratuitos");
    await expect(page.locator("#empieza-aqui h2")).toHaveText("Guía ficticia de laboratorio");
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByRole("status")).toHaveText("5 recursos");
    for (const card of await cards(page).all()) await expect(card.locator("a")).toHaveCount(1);
    await expect(page.getByRole("link", { name: /^Ver recurso\s*«Kit ficticio de contexto»$/ })).toHaveAttribute(
      "href",
      `${LIB}/kit-ficticio-contexto`,
    );
    await expect(page.getByRole("link", { name: /^Conocer la guía\s*«Guía ficticia de laboratorio»$/ })).toHaveAttribute(
      "href",
      `${LIB}/roadmap`,
    );
  });

  test("búsqueda sin acentos ni mayúsculas, en la URL y sin campos vacíos", async ({ page }) => {
    await page.goto(LIB);
    await page.getByLabel("Buscar", { exact: true }).fill("CONFIGURACION");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page).toHaveURL(`${LIB}?q=CONFIGURACION`);
    await expect(cards(page)).toHaveCount(1);
    await expect(page.getByRole("status")).toHaveText("1 de 5 recursos");
    await expect(page.getByLabel("Buscar", { exact: true })).toHaveValue("CONFIGURACION");
  });

  test("filtros combinados, estado sin coincidencias y limpiar", async ({ page }) => {
    await page.goto(LIB);
    await expect(page.locator('form[data-enhanced="true"]')).toHaveCount(1); // hidratado: los select se envían solos
    await page.getByLabel("Nivel").selectOption("intermedio");
    await expect(page).toHaveURL(`${LIB}?nivel=intermedio`);
    await expect(cards(page)).toHaveCount(3); // dos intermedios + la guía para todos los niveles
    await expect(page.locator('form[data-enhanced="true"]')).toHaveCount(1);
    await page.getByLabel("Temática").selectOption("Agentes");
    await expect(page).toHaveURL(/tema=Agentes/);
    await expect(cards(page)).toHaveCount(0);
    await expect(page.getByText("No encontramos recursos con estos filtros.")).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("0 de 5 recursos");
    await page.getByRole("link", { name: "Limpiar filtros" }).first().click();
    await expect(page).toHaveURL(LIB);
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByLabel("Nivel")).toHaveValue("");
    await expect(page.getByLabel("Temática")).toHaveValue("");
  });

  test("parámetros inválidos se ignoran", async ({ page }) => {
    await page.goto(`${LIB}?tema=Inventada&nivel=experto`);
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByLabel("Temática")).toHaveValue("");
    await expect(page.getByRole("link", { name: "Limpiar filtros" })).toHaveCount(0);
  });

  test("al volver desde una ficha se conservan los filtros", async ({ page }) => {
    await page.goto(`${LIB}?nivel=inicial`);
    await page.getByRole("link", { name: /Ver recurso\s*«Plantilla ficticia de agentes»/ }).click();
    await expect(page.locator("h1")).toHaveText("Plantilla ficticia de agentes");
    await page.goBack();
    await expect(page).toHaveURL(`${LIB}?nivel=inicial`);
    await expect(page.getByLabel("Nivel")).toHaveValue("inicial");
    await expect(cards(page)).toHaveCount(3);
  });

  test("sin recursos: estado vacío distinto, sin formulario", async ({ page }) => {
    await page.goto(`${LIB}?vacio=1`);
    await expect(page.getByText("Todavía no hay recursos publicados.")).toBeVisible();
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByText("No encontramos recursos con estos filtros.")).toHaveCount(0);
  });
});

test("la búsqueda funciona sin JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: baseURL! });
  const page = await context.newPage();
  await page.goto(LIB);
  await page.getByLabel("Temática").selectOption("Contexto");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/tema=Contexto/);
  await expect(cards(page)).toHaveCount(1);
  await context.close();
});

test.describe("ficha", () => {
  test("datos, relacionados filtrados y sin descarga si el archivo no está disponible", async ({ page }) => {
    const res = await page.goto(`${LIB}/kit-ficticio-configuracion`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("navigation", { name: "Ruta" })).toContainText("Recursos gratuitos");
    await expect(page.locator(".meta")).toContainText("0.0.1");
    await expect(page.getByText("M02 · Domina Claude Code", { exact: false })).toBeVisible();
    const related = page.locator(".related-list a");
    await expect(related).toHaveText(["Plantilla ficticia de agentes", "Guía ficticia de laboratorio"]);
    await expect(page.locator("a[download]")).toHaveCount(0);
    await expect(page.getByText("todavía no están disponibles para descargar", { exact: false })).toBeVisible();
    await expect(page.locator(".file-list")).toContainText("ZIP");
    await expect(page.locator(".file-list")).toContainText("17,5 KiB");
    await expect(page.locator(".steps-list")).toHaveCSS("list-style-type", "decimal");
  });

  test("con archivo disponible ofrece descarga directa sin registro", async ({ page }) => {
    await page.goto(`${LIB}/kit-ficticio-configuracion?descargas=1`);
    await expect(page.getByRole("link", { name: "Descargar ZIP" })).toHaveAttribute("download", "");
    await expect(page.getByText("Descarga directa, sin registro.")).toBeVisible();
  });

  test("descarga fallida: aviso anunciado sin ocultar la descarga (DEV-17)", async ({ page }) => {
    await page.goto(`${LIB}/kit-ficticio-configuracion?descargas=1&descarga=error`);
    // Acotado a <main>: fuera queda el anunciador de rutas de Next (también role="alert"), que monta o no según el momento.
    await expect(page.locator("main").getByRole("alert")).toHaveText(/No pudimos entregar el archivo/);
    await expect(page.getByRole("link", { name: "Descargar ZIP" })).toBeVisible();
  });

  test("sin relacionados no inventa ninguno", async ({ page }) => {
    await page.goto(`${LIB}/starter-ficticio-aplicaciones`);
    await expect(page.locator(".related-list")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Conocer la formación" })).toBeVisible();
  });

  test("slug desconocido: 404 real", async ({ page }) => {
    const res = await page.goto(`${LIB}/no-existe`);
    expect(res?.status()).toBe(404);
  });
});

test("roadmap: mapa de 4 niveles y entrega informativa sin formulario", async ({ page }) => {
  await page.goto(`${LIB}/roadmap`);
  await expect(page.locator("h1")).toHaveText("Guía ficticia de laboratorio");
  await expect(page.locator(".level-step")).toHaveCount(4);
  // La portada ocupa el ancho de su columna (antes colapsaba dentro del hero).
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const cover = await page.locator(".hero .resource-cover").boundingBox();
    const column = await page.locator(".hero .art").boundingBox();
    expect(cover!.width).toBeGreaterThan(column!.width - 2);
  }
  await expect(page.getByText("Entrega de la guía en preparación")).toBeVisible();
  await expect(page.locator("form, input")).toHaveCount(0);
  await page.getByRole("link", { name: "Ver mapa de aprendizaje" }).click();
  await expect(page.locator("#mapa-titulo")).toBeInViewport();
});

for (const path of [LIB, `${LIB}/kit-ficticio-configuracion`, `${LIB}/roadmap`]) {
  const name = path.split("/").pop();
  test(`${name}: sin overflow en 6 anchos y axe WCAG A/AA`, async ({ page }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectNoHorizontalOverflow(page);
      if (width === 390 || width === 1440) {
        await expectNoAxeViolations(page);
        await page.screenshot({ path: shotPath(`lab-${name}-${width}`), fullPage: true });
      }
    }
  });
}
