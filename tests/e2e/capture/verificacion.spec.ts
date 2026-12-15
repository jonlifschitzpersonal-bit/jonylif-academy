import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { WIDTHS, expectNoAxeViolations, expectNoHorizontalOverflow, shotPath, watchPage } from "../helpers";
import { confirmLinkIn, mailFor, runOutboxWorker, verificationState, withDb } from "./db";

/**
 * DEV-10 de punta a punta: build real, PostgreSQL embebido, procesador real del outbox y correo fake.
 * La persona solicita, «recibe» el correo, abre el enlace y confirma con el botón. Datos sintéticos.
 */
const WAITLIST = "/curso/claude-code/lista-de-espera";
const RECOVERY = `${WAITLIST}?recuperar=1`;
const newEmail = () => `v-${randomUUID().slice(0, 8)}@example.test`;
const email = (page: Page) => page.getByLabel("Correo electrónico (obligatorio)");

async function register(page: Page, address: string) {
  await page.goto(WAITLIST);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
  await email(page).fill(address);
  await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
}

/** Correos ya leídos por cada dirección (cada `deliver` consume exactamente uno). */
const consumed = new Map<string, number>();

/**
 * Corre el procesador y devuelve el enlace del SIGUIENTE correo de la dirección. Las pruebas corren en paralelo:
 * el procesador de otra prueba puede haber enviado ya este mensaje (o tenerlo reservado con SKIP LOCKED). Por eso
 * no se cuenta «lo que había antes» (podía incluir el correo esperado y la espera no terminaba nunca), sino cuántos
 * correos de esta dirección ya se leyeron.
 */
async function deliver(address: string): Promise<string> {
  const index = consumed.get(address) ?? 0;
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
  consumed.set(address, index + 1);
  return confirmLinkIn(mailFor(address)[index]!);
}

async function openLink(page: Page, link: string) {
  // Desde otra página: si solo cambiara el fragmento, el navegador no recargaría (como al abrir el correo).
  await page.goto("about:blank");
  await page.goto(link);
  await expect(page.locator('[data-phase="ready"], [data-phase="invalid"]')).toHaveCount(1);
}

test.describe("verificación por correo con backend real", () => {
  test("recorrido completo: solicitud → correo → enlace (GET sin efecto) → botón → «Ya estás en la lista de espera.»", async ({
    page,
    baseURL,
  }) => {
    const watch = watchPage(page, baseURL!);
    const address = newEmail();
    await register(page, address);
    const link = await deliver(address);

    const mail = mailFor(address).at(-1)!;
    expect(mail.subject).toBe("Confirma tu registro en la lista de espera");
    expect(link.startsWith(`${baseURL}/confirmar?p=curso#`)).toBe(true);

    // BE-06: el escáner o el prefetch hacen GET sin fragmento; ni eso ni abrir y recargar consumen el enlace.
    const bare = link.split("#")[0]!;
    for (let n = 0; n < 3; n++) expect((await page.request.get(bare)).status()).toBe(200);
    await openLink(page, link);
    await page.reload();
    expect((await verificationState(address))[0]).toMatchObject({ status: "accepted_pending", used: 0 });

    // El token sale de la barra de direcciones apenas se lee.
    await openLink(page, link);
    expect(page.url()).toBe(bare);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirma tu correo.");
    await expect(page.getByText("Abrir el enlace no confirma nada por sí solo")).toBeVisible();

    const confirmCall = page.waitForRequest((r) => r.url().endsWith("/api/confirm"));
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    const req = await confirmCall;
    expect(req.method()).toBe("POST");
    expect(req.url()).not.toContain("#");
    // Sin Referer: ni la URL de /confirmar viaja a la API (Playwright informa la cabecera ausente como "").
    expect(req.headers()["referer"] ?? "").toBe("");

    const done = page.getByRole("heading", { level: 1 });
    await expect(done).toHaveText("Ya estás en la lista de espera.");
    await expect(done).toBeFocused();
    await expect(page.getByText("No es una compra ni reserva una plaza.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Progreso" }).locator('[aria-current="step"]')).toHaveText("3. Confirmación");
    expect(await verificationState(address)).toEqual([
      { purpose: "waitlist_course", status: "confirmed", links: 1, used: 1, confirmed_events: 1 },
    ]);
    expect(watch.external).toEqual([]);
    expect(watch.consoleErrors).toEqual([]);
  });

  test("BE-07/08: el mismo enlace no sirve dos veces y ofrece pedir otro", async ({ page }) => {
    const address = newEmail();
    await register(page, address);
    const link = await deliver(address);
    await openLink(page, link);
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");

    await openLink(page, link);
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toHaveText("Este enlace ya no es válido.");
    await expect(heading).toBeFocused();
    await expect(page.getByRole("link", { name: "Solicitar otro enlace" })).toHaveAttribute("href", RECOVERY);
    expect((await verificationState(address))[0]).toMatchObject({ used: 1, confirmed_events: 1 });
  });

  test("enlace sin token o con un token inventado: no confirma y lleva a la recuperación", async ({ page }) => {
    await openLink(page, "/confirmar?p=curso");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    await openLink(page, `/confirmar?p=curso#${"A".repeat(43)}`);
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
  });

  test("cabeceras de /confirmar: sin Referer, sin caché, noindex; propósito desconocido o cerrado = 404", async ({ page }) => {
    const res = await page.request.get("/confirmar?p=curso");
    expect(res.status()).toBe(200);
    expect(res.headers()["referrer-policy"]).toBe("no-referrer");
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(res.headers()["x-robots-tag"]).toContain("noindex");
    const html = await res.text();
    expect(html).toContain('<meta name="referrer" content="no-referrer"');
    expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
    for (const path of ["/confirmar", "/confirmar?p=marketing", "/confirmar?p=roadmap"]) {
      expect((await page.request.get(path)).status(), path).toBe(404);
    }
    // DEV-11: flag de entrega y almacenamiento configurados, pero R00 sin entrega aprobada → todo sigue cerrado.
    for (const path of ["/recursos/roadmap/gracias", "/recursos/roadmap/guia", "/recursos/roadmap/descarga"]) {
      const r = await page.request.get(path, { maxRedirects: 0, headers: { cookie: `ja_r00=${"A".repeat(43)}` } });
      expect(r.status(), path).toBe(404);
      expect(r.headers()["cache-control"], path).toContain("no-store");
    }
    // Un GET a la API nunca confirma.
    expect((await page.request.get("/api/confirm")).status()).toBe(405);
  });

  test("BE-09: recuperación neutral; con una solicitud pendiente emite un enlace nuevo y el anterior deja de valer", async ({ page }) => {
    const address = newEmail();
    await register(page, address);
    const first = await deliver(address);
    // Pasada la espera mínima de 60 s (reloj controlado en la base desechable).
    await withDb((c) =>
      c.query(
        `update academy.verifications v set created_at = now() - interval '5 minutes'
           from academy.intents i join academy.contacts ct on ct.id = i.contact_id
          where v.intent_id = i.id and ct.email_key = $1`,
        [address],
      ),
    );

    await page.goto(RECOVERY);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solicita un nuevo enlace.");
    await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
    await email(page).fill(address);
    await page.getByRole("button", { name: "Solicitar otro enlace" }).click();
    const sent = page.getByRole("heading", { name: "Revisa tu correo." });
    await expect(sent).toBeVisible();
    await expect(sent).toBeFocused();
    expect(page.url()).not.toContain("example.test");

    const second = await deliver(address);
    expect(second).not.toBe(first);
    await openLink(page, first);
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
    await openLink(page, second);
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
  });

  test("BE-09: la recuperación de un correo no registrado responde igual y no crea nada", async ({ page }) => {
    const address = newEmail();
    await page.goto(RECOVERY);
    await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
    await email(page).fill(address);
    const res = page.waitForResponse((r) => r.url().endsWith("/api/intents/resend"));
    await page.getByRole("button", { name: "Solicitar otro enlace" }).click();
    expect((await res).status()).toBe(202);
    await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();
    await expect(page.getByText("Si existe una solicitud con esa dirección")).toBeVisible();
    expect(await verificationState(address)).toEqual([]);
  });

  test("«Solicitar otro enlace» desde «Revisa tu correo» usa el correo en memoria (nunca en la URL)", async ({ page }) => {
    const address = newEmail();
    await register(page, address);
    const call = page.waitForRequest((r) => r.url().endsWith("/api/intents/resend"));
    await page.getByRole("button", { name: "Solicitar otro enlace" }).click();
    const req = await call;
    expect(req.url()).not.toContain("example.test");
    expect(JSON.parse(req.postData()!)).toEqual({ purpose: "waitlist_course", email: address });
    await expect(page.locator("[data-resend]")).toHaveText(
      "Si la solicitud sigue pendiente, te enviaremos un enlace nuevo. Si acabas de pedir uno, espera un minuto.",
    );
  });

  test("el formulario y la ayuda enlazan a la recuperación", async ({ page }) => {
    await page.goto(WAITLIST);
    await expect(page.getByRole("link", { name: "Solicita un nuevo enlace" })).toHaveAttribute("href", RECOVERY);
    await page.goto("/ayuda");
    await page.locator("summary", { hasText: "¿Qué hago si mi enlace vence o no me llega el correo?" }).click();
    await expect(page.getByRole("link", { name: "Solicitar otro enlace" })).toHaveAttribute("href", RECOVERY);
  });

  for (const width of WIDTHS) {
    test(`confirmación y recuperación a ${width}px: sin desborde ni violaciones axe`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const address = newEmail();
      await register(page, address);
      const link = await deliver(address);
      await openLink(page, link);
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-10/confirmar-${width}`), fullPage: true });
      await page.getByRole("button", { name: "Confirmar mi correo" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-10/confirmado-${width}`), fullPage: true });

      await openLink(page, link);
      await page.getByRole("button", { name: "Confirmar mi correo" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Este enlace ya no es válido.");
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-10/no-valido-${width}`), fullPage: true });

      await page.goto(RECOVERY);
      await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
      if (width === 390 || width === 1440) await page.screenshot({ path: shotPath(`dev-10/recuperar-${width}`), fullPage: true });
    });
  }
});
