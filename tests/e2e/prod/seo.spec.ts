import { expect, test } from "@playwright/test";

/** DEV-07: ayuda, legales, 404, metadata, robots y sitemap contra el build de producción. */
const PUBLIC_PAGES = ["/", "/curso/claude-code", "/ayuda"];

test("cada página publicada tiene título y descripción propios, en español, sin canonical ni OG mientras no hay indexación", async ({
  page,
}) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    expect(title.length, path).toBeGreaterThan(5);
    expect(description?.length ?? 0, path).toBeGreaterThan(20);
    titles.add(title);
    descriptions.add(description!);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property^="og:"], meta[name^="twitter:"]')).toHaveCount(0);
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
  }
  expect(titles.size).toBe(PUBLIC_PAGES.length);
  expect(descriptions.size).toBe(PUBLIC_PAGES.length);
});

test("robots.txt bloquea todo y no anuncia sitemap; sitemap.xml no lista ninguna URL", async ({ request }) => {
  const robots = await request.get("/robots.txt");
  expect(robots.status()).toBe(200);
  const body = await robots.text();
  expect(body).toMatch(/Disallow: \//);
  expect(body).not.toMatch(/Sitemap:/i);
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  expect(await sitemap.text()).not.toMatch(/<url>/);
});

test("ayuda: preguntas actuales, sin contacto inventado ni formularios", async ({ page }) => {
  const res = await page.goto("/ayuda");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Encuentra el siguiente paso.");
  await expect(page.locator(".accordion summary")).toHaveCount(3);
  await expect(page.getByText("Todavía no hay un canal de contacto publicado.")).toBeVisible();
  await expect(page.locator('a[href^="mailto:"], form, input')).toHaveCount(0);
  await page.locator(".accordion summary").first().press("Enter");
  await expect(page.getByText("No hay fecha de inscripción confirmada.")).toBeVisible();
});

for (const path of ["/privacidad", "/terminos"]) {
  test(`${path}: 404 real mientras no haya texto aprobado`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(404);
    expect(await res.text()).not.toMatch(/maqueta|política de privacidad vigente/i);
  });
}

// Los dos tipos de 404: el armado de antemano (ficha inexistente) y el armado al pedirlo (`/recursos` sin recursos,
// que Next entrega como documento de error y se arma en el navegador). Salir de este último con el fundido entre
// páginas colgaba WebKit (defecto D1 de DEV-17); por eso los botones del 404 navegan con carga completa.
for (const path of ["/recursos/kit-que-no-existe", "/recursos"]) {
  test(`404 ${path}: vuelve al inicio o a la formación; sin recursos mientras no haya publicados`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    const actions = page.locator("main .actions a");
    await expect(actions).toHaveText(["Volver al inicio", "Conocer la formación"]);
    await actions.nth(1).click();
    await expect(page).toHaveURL(/\/curso\/claude-code$/);
    await expect(page.locator("h1")).toBeVisible();
  });
}

test("el footer enlaza Ayuda y no muestra legales sin aprobar", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Ayuda" })).toHaveAttribute("href", "/ayuda");
  await expect(footer.getByRole("link", { name: /Privacidad|Términos/ })).toHaveCount(0);
});
