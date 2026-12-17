import { expect, test } from "@playwright/test";

/**
 * DEV-05: inicio y curso contra el build de producción.
 * Comprueba contenido según el handoff, enlaces internos reales, anclas, programa por teclado,
 * historial (atrás/adelante/refresh) y ausencia de promesas no aprobadas.
 */

const FORBIDDEN_COPY = [
  /comprar|checkout|carrito|pagar/i,
  /plazas? (limitadas|disponibles)|últimas plazas|oferta|descuento|precio especial/i,
  /\b20\d\d\b/, // ningún año: no hay fechas confirmadas
  /€|\$\s?\d|USD|ARS/,
  /testimonio/i,
  /Borrador interno|R00|Registro simulado|pendiente de incorporar/i, // notas internas del prototipo
];

/** Perfiles del propietario, los únicos enlaces externos permitidos (DEV-21). */
const OWNER_PROFILES = ["https://www.udemy.com/user/jonathan-yoel-lifschitz/", "https://www.youtube.com/@jonyl6940"];

for (const path of ["/", "/curso/claude-code", "/ayuda"]) {
  test(`${path}: sin compra, precio, fechas, urgencia ni notas internas`, async ({ page }) => {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    for (const re of FORBIDDEN_COPY) expect(text, `${re}`).not.toMatch(re);
  });

  test(`${path}: todos los enlaces internos responden 200; los únicos externos son los perfiles del propietario`, async ({
    page,
    request,
    baseURL,
  }) => {
    await page.goto(path);
    const links = await page.locator("a[href]").evaluateAll((as) =>
      as.map((a) => ({ href: (a as HTMLAnchorElement).href, target: a.getAttribute("target"), rel: a.getAttribute("rel") })),
    );
    expect(links.length).toBeGreaterThan(0);
    // Externos: solo los perfiles de Udemy y YouTube del propietario (DEV-21, pedido suyo), en pestaña nueva y sin
    // opener ni Referer. Cualquier otro enlace a terceros sigue prohibido.
    for (const l of links.filter((l) => !l.href.startsWith(baseURL!))) {
      expect(OWNER_PROFILES, `enlace externo: ${l.href}`).toContain(l.href);
      expect(l.target, l.href).toBe("_blank");
      expect(l.rel, l.href).toBe("noopener noreferrer");
    }
    const hrefs = links.map((l) => l.href).filter((h) => h.startsWith(baseURL!));
    for (const href of new Set(hrefs)) {
      const url = new URL(href);
      const res = await request.get(url.pathname);
      expect(res.status(), href).toBe(200);
      if (url.hash) {
        await page.goto(href);
        await expect(page.locator(url.hash), `ancla ${url.hash}`).toHaveCount(1);
        await page.goto(path);
      }
    }
  });

  test(`${path}: jerarquía de encabezados sin saltos`, async ({ page }) => {
    await page.goto(path);
    const levels = await page.locator("main h1, main h2, main h3, main h4").evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
    expect(levels[0]).toBe(1);
    for (let i = 1; i < levels.length; i++) expect(levels[i]! - levels[i - 1]!).toBeLessThanOrEqual(1);
  });
}

test.describe("inicio", () => {
  test("orden del prototipo y CTA principal hacia la formación", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveText("Aprende a construir con inteligencia artificial.");
    // Orden y contenido de los títulos; los saltos de línea (p. ej. «Claude Code:» / «De Cero a Experto», DEV-21) no cuentan.
    const h2 = (await page.locator("main h2").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    expect(h2).toEqual([
      "Claude Code: De Cero a Experto",
      "De las ideas a proyectos reales.",
      "Aprende. Practica. Comprueba. Construye.",
      "Hola, soy Jonathan.",
      "Preguntas frecuentes",
      "Todo empieza con una idea.",
    ]);
    const eyebrows = await page.locator("main section:not(.hero) > .wrap > .stack > .eyebrow").allInnerTexts();
    expect(eyebrows.map((e) => e.slice(0, 2))).toEqual(["02", "03", "04", "05", "06", "07"]);
    await page.getByRole("link", { name: "Ver la formación" }).first().click();
    await expect(page).toHaveURL(/\/curso\/claude-code$/);
    await expect(page.locator("h1")).toHaveText("Claude Code: De Cero a Experto");
  });

  test("las cifras se presentan como programa previsto", async ({ page }) => {
    await page.goto("/");
    // Las del programa; la sección del instructor tiene las suyas (DEV-21).
    const stats = page.locator("#formacion").getByRole("definition");
    await expect(stats).toHaveText(["4", "11", "55"]);
    await expect(page.getByText("Clases previstas")).toBeVisible();
  });

  test("sobre mí: foto, rol de especialista en automatización con IA y cifras del instructor (DEV-21)", async ({ page }) => {
    await page.goto("/");
    const about = page.locator("#sobre-mi");
    await expect(about.getByRole("img", { name: "Retrato de Jonathan Lifschitz" })).toBeVisible();
    await expect(about).toContainText("Especialista en automatización con inteligencia artificial");
    await expect(about).not.toContainText(/Product Designer/i);
    // Las cifras suben una vez al entrar (DEV-22, ADR-0024): los lectores reciben siempre el valor final y la parte que
    // cuenta va oculta para ellos; al llegar a la sección, el número visible termina en el mismo valor.
    await expect(about.locator("dd .sr-only")).toHaveText(["+65K", "+19K", "+10K"]);
    for (const n of await about.locator("dd [data-count]").all()) await expect(n).toHaveAttribute("aria-hidden", "true");
    // En la biografía, cada mención de Udemy y YouTube es un enlace a su perfil, en pestaña nueva y avisado. Las
    // etiquetas de las cifras van sin enlace (pedido del propietario).
    await expect(about.locator("dl a")).toHaveCount(0);
    const text = (await about.locator(".stack > p").allInnerTexts()).join(" ");
    const mentions = (text.match(/Udemy|YouTube/g) ?? []).length;
    const udemy = about.getByRole("link", { name: "Udemy (se abre en una pestaña nueva)" });
    const youtube = about.getByRole("link", { name: "YouTube (se abre en una pestaña nueva)" });
    expect((await udemy.count()) + (await youtube.count())).toBe(mentions);
    expect(mentions).toBeGreaterThanOrEqual(2);
    for (const l of await udemy.all()) await expect(l).toHaveAttribute("href", OWNER_PROFILES[0]!);
    for (const l of await youtube.all()) await expect(l).toHaveAttribute("href", OWNER_PROFILES[1]!);
    // Carga diferida: al llegar a la sección, la foto se descarga y se muestra.
    const img = about.locator("img");
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
    await about.locator("dl").scrollIntoViewIfNeeded();
    await expect(about.locator("dd [data-count]")).toHaveText(["+65K", "+19K", "+10K"], { timeout: 5_000 });
  });

  test("sin recursos aprobados: sin bloque de recursos ni pregunta sobre recursos", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/recursos gratuitos/i)).toHaveCount(0);
    await expect(page.getByText("¿Qué diferencia hay entre los recursos y el curso?")).toHaveCount(0);
  });

  test("«Sobre mí» desde otra ruta lleva a la sección del instructor", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/curso/claude-code");
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Sobre mí" }).click();
    await expect(page).toHaveURL(/\/#sobre-mi$/);
    await expect(page.getByRole("heading", { name: "Hola, soy Jonathan." })).toBeInViewport();
  });
});

test.describe("curso", () => {
  test("estado en preparación, migas y lista de espera informativa sin formulario", async ({ page }) => {
    await page.goto("/curso/claude-code");
    await expect(page.getByRole("navigation", { name: "Ruta" })).toContainText("Inicio");
    await expect(page.getByText("Formación en preparación")).toBeVisible();
    const waitlist = page.locator("#lista-de-espera");
    await expect(waitlist.getByText("La lista de espera todavía no está abierta.", { exact: false })).toBeVisible();
    await expect(page.locator("form, input, textarea, select")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /avísame|unirme/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /avísame|unirme/i })).toHaveCount(0);
    await expect(page.getByText("No hay fecha de inscripción confirmada.", { exact: false })).toHaveCount(1);
  });

  test("programa: 4 niveles y 11 módulos numerados M01–M11, consultable sin registro", async ({ page }) => {
    await page.goto("/curso/claude-code#programa");
    const program = page.locator("#programa-niveles");
    await expect(program.locator("summary")).toHaveCount(4);
    await expect(program.locator("summary").first()).toContainText("Nivel 01 — Primeros pasos y tus primeros agentes");
    await page.getByRole("button", { name: "Mostrar todos los módulos" }).click();
    await expect(program.locator("details[open]")).toHaveCount(4);
    const items = program.locator("li");
    await expect(items).toHaveCount(11);
    await expect(items.first()).toBeVisible();
    await expect(items.last()).toHaveText("Construye tu propio sistema de IA");
    const numbers = await program.locator("ol").evaluateAll((ols) => ols.map((o) => (o as HTMLOListElement).start));
    expect(numbers).toEqual([1, 4, 7, 9]);
    // El número es visible (el reset de Tailwind quitaba los marcadores de lista).
    await expect(program.locator("ol").first()).toHaveCSS("list-style-type", "decimal");
    await expect(page.getByRole("button", { name: "Ocultar todos los módulos" })).toBeVisible();
    await page.getByRole("button", { name: "Ocultar todos los módulos" }).click();
    await expect(program.locator("details[open]")).toHaveCount(0);
  });

  test("programa por teclado: Enter abre un nivel y el foco se mantiene en él", async ({ page }) => {
    await page.goto("/curso/claude-code");
    const summary = page.locator("#programa-niveles summary").nth(2);
    await summary.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#nivel-03")).toHaveAttribute("open", "");
    await expect(summary).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.locator("#nivel-03")).not.toHaveAttribute("open", "");
  });

  test("CTA «Ver programa» lleva al programa; atrás, adelante y refresh mantienen la página", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Conoce el programa" }).click();
    await expect(page).toHaveURL(/\/curso\/claude-code#programa$/);
    await expect(page.locator("#programa-titulo")).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("h1")).toHaveText("Aprende a construir con inteligencia artificial.");
    await page.goForward();
    await expect(page).toHaveURL(/#programa$/);
    await page.reload();
    await expect(page.locator("h1")).toHaveText("Claude Code: De Cero a Experto");
    await expect(page.locator("#programa-titulo")).toBeInViewport();
  });

  test("mobile 320px: módulos completos sin cortes", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/curso/claude-code");
    await page.getByRole("button", { name: "Mostrar todos los módulos" }).click();
    const clipped = await page.locator("#programa-niveles li, #programa-niveles summary").evaluateAll((els) =>
      els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
    );
    expect(clipped).toEqual([]);
  });
});
