import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { LINKS_NOT_TABBABLE } from "../helpers";
import { confirmLinkIn, mailFor, runOutboxWorker } from "./db";

/**
 * DEV-14 (P04 §9, QA-09): el recorrido principal completo solo con teclado y backend real.
 * Inicio → curso → formulario → solicitud → correo fake → confirmación, y recuperación del enlace.
 * No reemplaza la prueba con lector de pantalla (QA-11, pendiente de una persona).
 */
const newEmail = () => `k-${randomUUID().slice(0, 8)}@example.test`;

/** Avanza el foco con Tab hasta el elemento indicado (o falla tras `max` pasos). */
async function tabTo(page: Page, target: ReturnType<Page["getByRole"]>, max = 60) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
  }
  throw new Error("no se llegó al elemento con Tab");
}

test("solo teclado: del inicio a «Ya estás en la lista de espera.»", async ({ page, browserName, isMobile }) => {
  test.skip(isMobile, "recorrido de teclado físico: escritorio");
  test.skip(browserName === "webkit", LINKS_NOT_TABBABLE);
  test.slow();
  const address = newEmail();
  await page.goto("/");
  await tabTo(page, page.getByRole("link", { name: /Formación/ }).first());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/curso\/claude-code$/);

  await tabTo(page, page.getByRole("link", { name: /lista de espera/i }).first());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/lista-de-espera$/);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);

  const field = page.getByLabel("Correo electrónico (obligatorio)");
  await tabTo(page, field);
  // Primero un error: se anuncia junto al campo y el foco vuelve a él.
  await page.keyboard.type("sin-arroba");
  await tabTo(page, page.getByRole("button", { name: "Unirme a la lista de espera" }));
  await page.keyboard.press("Enter");
  await expect(field).toBeFocused();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Control+A");
  await page.keyboard.type(address);
  // La casilla de novedades se deja sin marcar: Tab la atraviesa sin cambiarla.
  const optIn = page.getByRole("checkbox", { name: /novedades de la academia/ });
  await tabTo(page, page.getByRole("button", { name: "Unirme a la lista de espera" }));
  await expect(optIn).not.toBeChecked();
  await page.keyboard.press("Enter");
  const sent = page.getByRole("heading", { name: "Revisa tu correo." });
  await expect(sent).toBeVisible();
  await expect(sent).toBeFocused();

  await expect
    .poll(() => {
      if (mailFor(address).length === 0) runOutboxWorker();
      return mailFor(address).length;
    }, { timeout: 15_000 })
    .toBeGreaterThan(0);
  await page.goto("about:blank");
  await page.goto(confirmLinkIn(mailFor(address)[0]!));
  await expect(page.locator('[data-phase="ready"]')).toHaveCount(1);
  await tabTo(page, page.getByRole("button", { name: "Confirmar mi correo" }));
  await page.keyboard.press("Enter");
  const done = page.getByRole("heading", { level: 1 });
  await expect(done).toHaveText("Ya estás en la lista de espera.");
  await expect(done).toBeFocused();
});

test("solo teclado: recuperación neutral desde el formulario", async ({ page, browserName, isMobile }) => {
  test.skip(isMobile, "recorrido de teclado físico: escritorio");
  test.skip(browserName === "webkit", LINKS_NOT_TABBABLE);
  await page.goto("/curso/claude-code/lista-de-espera");
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
  await tabTo(page, page.getByRole("link", { name: /nuevo enlace|otro enlace/i }).first());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Solicita un nuevo enlace.");
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
  await tabTo(page, page.getByLabel("Correo electrónico (obligatorio)"));
  await page.keyboard.type(newEmail());
  await tabTo(page, page.getByRole("button", { name: "Solicitar otro enlace" }));
  await page.keyboard.press("Enter");
  const sent = page.getByRole("heading", { name: "Revisa tu correo." });
  await expect(sent).toBeVisible();
  await expect(sent).toBeFocused();
});
