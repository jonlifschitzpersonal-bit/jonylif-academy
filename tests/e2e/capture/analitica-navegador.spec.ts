import { randomUUID } from "node:crypto";
import { expect, test, type Page, type Request } from "@playwright/test";
import { buildHasAnalytics } from "../helpers";
import { withDb } from "./db";

/**
 * DEV-13 · eventos del NAVEGADOR (AN-03). Solo aplica a un build hecho con ANALYTICS_ENABLED=true (el envío se
 * decide al construir). Con el build por defecto estas pruebas quedan omitidas (NOT RUN), no aprobadas:
 *   ANALYTICS_ENABLED=true npm run build && npx playwright test --project=capture analitica-navegador
 * y después volver a construir sin el flag. Cada prueba usa un contenido de campaña propio para contar sus eventos.
 */
const YT = "utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027&utm_term=r00";

function collect(page: Page) {
  const sent: { body: Record<string, unknown>; req: Request }[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/api/events")) sent.push({ body: JSON.parse(req.postData() ?? "{}") as Record<string, unknown>, req });
  });
  return sent;
}

const eventsWith = (content: string) =>
  withDb(async (c) => {
    const { rows } = await c.query<{ event_name: string; n: number }>(
      `select event_name, count(*)::int as n from academy.analytics_events where utm_content = $1 group by 1 order by 1`,
      [content],
    );
    return Object.fromEntries(rows.map((r) => [r.event_name, r.n]));
  });

test.describe("eventos del navegador (build con analítica)", () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!(await buildHasAnalytics(page)), "El build no incluye analítica del navegador (por defecto): NOT RUN");
  });

  test("una vista por navegación efectiva, con la campaña de la URL; el prefetch no cuenta; recargar sí", async ({ page }) => {
    const sent = collect(page);
    await page.goto(`/?${YT}&utm_content=legacy_app_pinned`);
    await expect.poll(() => sent.length).toBe(1);
    await page.waitForLoadState("networkidle");
    // El inicio precarga enlaces (prefetch) sin montar esas páginas: ningún evento más.
    expect(sent.map((s) => s.body.name)).toEqual(["home_view"]);
    expect(sent[0]!.body).toEqual({
      v: 1,
      name: "home_view",
      page: "home",
      campaign: { source: "youtube", medium: "organic_video", campaign: "roadmap_claude_code_2027", content: "legacy_app_pinned", term: "r00" },
    });
    // Sin cookies, sin Referer, sin URL ni datos de la persona.
    const h = await sent[0]!.req.allHeaders();
    expect(h["cookie"]).toBeUndefined();
    expect(h["referer"] ?? "").toBe("");
    expect(sent[0]!.req.postData()).not.toMatch(/utm_|http|@/);

    await page.reload();
    await expect.poll(() => sent.length).toBe(2);
    await expect.poll(() => eventsWith("legacy_app_pinned")).toEqual({ home_view: 2 });

    // Navegación en el cliente hacia el curso: una vista del curso, sin campaña (la URL ya no la trae).
    await page.getByRole("link", { name: "Formación" }).first().click();
    await expect(page).toHaveURL(/\/curso\/claude-code$/);
    await expect.poll(() => sent.map((s) => s.body.name)).toEqual(["home_view", "home_view", "course_view"]);
    expect(sent[2]!.body).toEqual({ v: 1, name: "course_view", page: "course" });
  });

  test("formulario: una vista del formulario y la solicitud lleva la campaña saneada al servidor", async ({ page }) => {
    const sent = collect(page);
    const content = "legacy_frontend_pinned";
    const address = `nav-${randomUUID().slice(0, 8)}@example.test`;
    await page.goto(`/curso/claude-code/lista-de-espera?${YT}&utm_content=${content}&email=${encodeURIComponent("x@example.test")}`);
    await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
    await expect.poll(() => sent.map((s) => s.body.name)).toEqual(["waitlist_form_view"]);
    await page.getByLabel("Correo electrónico (obligatorio)").fill(address);
    await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    await expect.poll(() => eventsWith(content)).toEqual({ waitlist_form_view: 1, waitlist_signup_requested: 1 });
    // Ningún evento lleva el parámetro ajeno de la URL.
    for (const s of sent) expect(JSON.stringify(s.body)).not.toContain("example.test");
  });

  test("páginas con credenciales (confirmar, baja) no envían eventos", async ({ page }) => {
    const sent = collect(page);
    await page.goto(`/confirmar?p=curso&${YT}&utm_content=v01_pinned#${"A".repeat(43)}`);
    await page.goto(`/novedades/baja#${"A".repeat(43)}`);
    await page.waitForLoadState("networkidle");
    expect(sent).toEqual([]);
  });
});
