import { expect, test } from "@playwright/test";
import { PUBLIC_CONTACT_EMAIL } from "../../../src/content/contact";

/** DEV-07: ayuda, legales, 404, metadata, robots y sitemap contra el build de producción. */
const PUBLIC_PAGES = ["/", "/curso/claude-code", "/ayuda", "/privacidad", "/terminos"];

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

test("ayuda: preguntas actuales y el contacto aprobado, sin formularios", async ({ page }) => {
  const res = await page.goto("/ayuda");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Encuentra el siguiente paso.");
  await expect(page.locator(".accordion summary")).toHaveCount(3);
  await expect(page.locator('a[href^="mailto:"]')).toHaveAttribute("href", `mailto:${PUBLIC_CONTACT_EMAIL}`);
  await expect(page.locator("form, input")).toHaveCount(0);
  await page.locator(".accordion summary").first().press("Enter");
  await expect(page.getByText("No hay fecha de inscripción confirmada.")).toBeVisible();
});

for (const [path, title, version] of [
  ["/privacidad", "Aviso de privacidad", "Versión 1.1 · vigente desde el 18 de diciembre de 2026"],
  ["/terminos", "Términos de uso", "Versión 1.1 · vigente desde el 18 de diciembre de 2026"],
] as const) {
  test(`${path}: versión aprobada, con versión, fecha y contacto`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(title);
    await expect(page.getByText(version)).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]').first()).toHaveAttribute("href", `mailto:${PUBLIC_CONTACT_EMAIL}`);
    await expect(page.locator("main")).not.toContainText(/REVISIÓN LEGAL|borrador|maqueta/i);
  });
}

// Los dos tipos de 404: el armado de antemano (ficha inexistente) y el armado al pedirlo (`/recursos/roadmap`
// sin R00, que Next entrega como documento de error y se arma en el navegador). Salir de este último con el fundido entre
// páginas colgaba WebKit (defecto D1 de DEV-17); por eso los botones del 404 navegan con carga completa.
for (const path of ["/recursos/kit-que-no-existe", "/recursos/roadmap"]) {
  test(`404 ${path}: vuelve al inicio, a la formación o a los recursos publicados`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(404);
    const actions = page.locator("main .actions a");
    await expect(actions).toHaveText(["Volver al inicio", "Conocer la formación", "Explorar recursos"]);
    await actions.nth(1).click();
    await expect(page).toHaveURL(/\/curso\/claude-code$/);
    await expect(page.locator("h1")).toBeVisible();
  });
}

test("el footer enlaza Ayuda y los legales aprobados", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: "Ayuda" })).toHaveAttribute("href", "/ayuda");
  await expect(footer.getByRole("link", { name: "Privacidad" })).toHaveAttribute("href", "/privacidad");
  await expect(footer.getByRole("link", { name: "Términos" })).toHaveAttribute("href", "/terminos");
});
