import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath, watchPage } from "../helpers";
import { confirmLinkIn, mailFor, runOutboxWorker, withDb, type FakeMail } from "./db";

/**
 * DEV-12 de punta a punta: build real, PostgreSQL embebido, procesador real del outbox y correo fake.
 * Casilla de novedades → confirmar el curso → correo aparte de novedades → confirmar con su botón → baja con el
 * enlace del correo (GET sin efecto, POST con el botón). Datos sintéticos.
 */
const WAITLIST = "/curso/claude-code/lista-de-espera";
const newEmail = () => `n-${randomUUID().slice(0, 8)}@example.test`;
const UNSUB_RE = /^(http\S+\/novedades\/baja#[A-Za-z0-9_-]{43})$/m;

async function register(page: Page, address: string, marketing: boolean) {
  await page.goto(WAITLIST);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
  await page.getByLabel("Correo electrónico (obligatorio)").fill(address);
  if (marketing) await page.getByRole("checkbox", { name: /novedades de la academia/ }).check();
  await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
}

/** Espera el correo número `index` de la dirección, corriendo el procesador real si hace falta. */
async function mailAt(address: string, index: number): Promise<FakeMail> {
  await expect
    .poll(
      () => {
        if (mailFor(address).length > index) return mailFor(address).length;
        runOutboxWorker();
        return mailFor(address).length;
      },
      { message: "el correo fake no recibió el mensaje", timeout: 15_000 },
    )
    .toBeGreaterThan(index);
  return mailFor(address)[index]!;
}

async function openLink(page: Page, link: string) {
  await page.goto("about:blank");
  await page.goto(link);
  await expect(page.locator('[data-phase="ready"], [data-phase="invalid"]')).toHaveCount(1);
}

async function prefState(address: string) {
  return withDb(async (c) => {
    const { rows } = await c.query(
      `select p.state,
              (select string_agg(i.purpose || ':' || i.status, ',' order by i.purpose) from academy.intents i where i.contact_id = ct.id) as intents
         from academy.contacts ct left join academy.marketing_preferences p on p.contact_id = ct.id
        where ct.email_key = $1`,
      [address],
    );
    return rows[0] as { state: string | null; intents: string };
  });
}

/** Registro con casilla + confirmación del curso: devuelve el correo de novedades. */
async function upToNewsMail(page: Page, address: string): Promise<FakeMail> {
  await register(page, address, true);
  const course = await mailAt(address, 0);
  expect(course.subject).toBe("Confirma tu registro en la lista de espera");
  await openLink(page, confirmLinkIn(course));
  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
  const news = await mailAt(address, 1);
  expect(news.subject).toBe("Confirma si quieres recibir novedades");
  return news;
}

test.describe("novedades: confirmación propia y baja con backend real (DEV-12)", () => {
  test("BE-16/17: recorrido completo — casilla → curso → correo de novedades → confirmar → baja", async ({ page, baseURL, browserName }) => {
    const watch = watchPage(page, baseURL!);
    const address = newEmail();

    // Antes de confirmar la dirección no sale el correo de novedades: uno por vez.
    await register(page, address, true);
    await mailAt(address, 0);
    runOutboxWorker();
    expect(mailFor(address)).toHaveLength(1);
    expect(await prefState(address)).toMatchObject({ state: "pending" });
    await openLink(page, confirmLinkIn(mailFor(address)[0]!));
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
    // Confirmar el curso no suscribe.
    expect(await prefState(address)).toMatchObject({ state: "pending" });

    const news = await mailAt(address, 1);
    expect(news.subject).toBe("Confirma si quieres recibir novedades");
    const link = confirmLinkIn(news);
    expect(link.startsWith(`${baseURL}/confirmar?p=novedades#`)).toBe(true);

    // GET sin efecto: abrir y recargar no confirma.
    await openLink(page, link);
    expect(page.url()).toBe(link.split("#")[0]);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("¿Quieres recibir novedades?");
    expect(await prefState(address)).toMatchObject({ state: "pending" });
    await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
    const done = page.getByRole("heading", { level: 1 });
    await expect(done).toHaveText("Recibirás nuestras novedades.");
    await expect(done).toBeFocused();
    await expect(page.getByText("Novedades confirmadas")).toBeVisible();
    // Sus enlaces llevan a páginas que existen (no a /recursos, que da 404 sin recursos aprobados).
    for (const href of await page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href")))) {
      expect((await page.request.get(href!)).status(), href!).toBe(200);
    }
    expect(await prefState(address)).toEqual({ state: "opted_in", intents: "marketing:confirmed,waitlist_course:confirmed" });

    // Baja: el enlace del correo abre una pantalla que no cambia nada hasta pulsar el botón.
    const unsub = UNSUB_RE.exec(news.text)![1]!;
    const bare = unsub.split("#")[0]!;
    for (let n = 0; n < 3; n++) expect((await page.request.get(bare)).status()).toBe(200);
    await openLink(page, unsub);
    expect(page.url()).toBe(bare);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Darte de baja de las novedades.");
    await expect(page.getByText("Abrir este enlace no cambia nada por sí solo")).toBeVisible();
    expect(await prefState(address)).toMatchObject({ state: "opted_in" });

    const call = page.waitForRequest((r) => r.url().endsWith("/api/preferences"));
    await page.getByRole("button", { name: "Darme de baja" }).click();
    const req = await call;
    expect(req.method()).toBe("POST");
    expect(req.headers()["referer"] ?? "").toBe("");
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("No te enviaremos más novedades.");
    await expect(heading).toBeFocused();
    // La baja no toca la lista de espera.
    expect(await prefState(address)).toEqual({ state: "opted_out", intents: "marketing:revoked,waitlist_course:confirmed" });

    // Idempotente: el mismo enlace otra vez da el mismo resultado.
    await openLink(page, unsub);
    await page.getByRole("button", { name: "Darme de baja" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("No te enviaremos más novedades.");
    // Todo el recorrido feliz, sin terceros ni errores de consola.
    expect(watch.external).toEqual([]);
    expect(watch.consoleErrors).toEqual([]);

    // Y el enlace de confirmación usado ya no vale (el 410 esperado sí queda en la consola del navegador).
    await openLink(page, link);
    await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    await expect(page.getByText("vuelve a marcar la casilla de novedades")).toBeVisible();
    await expect(page.getByRole("link", { name: "Solicitar otro enlace" })).toHaveCount(0);
    // Chromium y WebKit anotan el recurso fallido; Firefox no registra en consola las respuestas de fetch con error.
    if (browserName === "firefox") expect(watch.consoleErrors).toEqual([]);
    else expect(watch.consoleErrors.map((e) => e.replace(/^Failed to load resource: /, ""))).toEqual([expect.stringMatching(/410/)]);
  });

  test("BE-16: la baja antes de confirmar prevalece: el enlace de novedades deja de valer", async ({ page }) => {
    const address = newEmail();
    const news = await upToNewsMail(page, address);
    await openLink(page, UNSUB_RE.exec(news.text)![1]!);
    await page.getByRole("button", { name: "Darme de baja" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("No te enviaremos más novedades.");
    await openLink(page, confirmLinkIn(news));
    await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    expect(await prefState(address)).toMatchObject({ state: "opted_out" });
  });

  test("sin casilla: no hay correo de novedades al confirmar el curso", async ({ page }) => {
    const address = newEmail();
    await register(page, address, false);
    await openLink(page, confirmLinkIn(await mailAt(address, 0)));
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
    runOutboxWorker();
    expect(mailFor(address)).toHaveLength(1);
    expect(await prefState(address)).toMatchObject({ state: null });
  });

  test("baja con enlace sin credencial o inventado: «no es válido», sin cambios", async ({ page }) => {
    await openLink(page, "/novedades/baja");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    await openLink(page, `/novedades/baja#${"A".repeat(43)}`);
    await page.getByRole("button", { name: "Darme de baja" }).click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Este enlace ya no es válido.");
    await expect(heading).toBeFocused();
    await expect(page.getByRole("link", { name: "Ayuda" }).first()).toBeVisible();
  });

  test("ayuda: con novedades abiertas explica cómo darse de baja", async ({ page }) => {
    await page.goto("/ayuda");
    await expect(page.getByText("¿Cómo dejo de recibir novedades?")).toBeVisible();
  });

  test("cabeceras de /novedades/baja y API: sin Referer, sin caché, noindex; GET a la API no da de baja", async ({ page }) => {
    const res = await page.request.get("/novedades/baja");
    expect(res.status()).toBe(200);
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
    const html = await res.text();
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
    expect((await page.request.get("/api/preferences")).status()).toBe(405);
    expect((await page.request.get("/confirmar?p=novedades")).status()).toBe(200);
  });

  test("accesibilidad y reflow: confirmar novedades y baja en todos los anchos", async ({ page }) => {
    // Seis anchos con axe dos veces cada uno: ~15 s en Chromium, más en Firefox y WebKit (DEV-14).
    test.slow();
    const address = newEmail();
    const news = await upToNewsMail(page, address);
    const unsub = UNSUB_RE.exec(news.text)![1]!;
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await openLink(page, confirmLinkIn(news));
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-12/confirmar-novedades-${width}`), fullPage: true });
      await openLink(page, unsub);
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-12/baja-${width}`), fullPage: true });
    }
    await page.setViewportSize({ width: 390, height: 900 });
    await openLink(page, confirmLinkIn(news));
    await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recibirás nuestras novedades.");
    await expectNoAxeViolations(page);
    await page.screenshot({ path: shotPath("dev-12/novedades-confirmadas-390"), fullPage: true });
    await openLink(page, unsub);
    await page.getByRole("button", { name: "Darme de baja" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("No te enviaremos más novedades.");
    await expectNoAxeViolations(page);
    await page.screenshot({ path: shotPath("dev-12/baja-registrada-390"), fullPage: true });
  });
});
