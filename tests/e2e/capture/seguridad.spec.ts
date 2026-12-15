import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { confirmLinkIn, mailFor, runOutboxWorker, withDb, type FakeMail } from "./db";

/**
 * DEV-14 (P04 §8, QA-03 y QA-14) con backend real: límites de cuerpo por HTTP en cada API y un canario de datos
 * personales que recorre solicitud, confirmación, novedades, baja y recuperación, y después se busca en el
 * registro del servidor, en la analítica y en la cola de correo.
 */
const WAITLIST = "/curso/claude-code/lista-de-espera";
const UNSUB_RE = /^(http\S+\/novedades\/baja#[A-Za-z0-9_-]{43})$/m;
const TOKEN_RE = /#([A-Za-z0-9_-]{43})$/m;

const APIS = ["/api/intents", "/api/intents/resend", "/api/confirm", "/api/preferences", "/api/events"] as const;

for (const path of APIS) {
  test(`${path}: un cuerpo de 256 KiB se rechaza con 413 sin tocar la base`, async ({ page, baseURL }) => {
    const before = await withDb(async (c) => (await c.query(`select count(*)::int as n from academy.contacts`)).rows[0].n as number);
    const res = await page.request.post(path, {
      headers: { origin: baseURL!, "content-type": "application/json", "idempotency-key": randomUUID() },
      data: JSON.stringify({ purpose: "waitlist_course", email: "x@example.test", pad: "x".repeat(256 * 1024) }),
    });
    expect(res.status()).toBe(413);
    expect(res.headers()["cache-control"]).toBe("no-store");
    expect(await res.text()).not.toMatch(/\bat \S+ \(\S+\.(?:js|ts):\d+:\d+\)|node_modules\//);
    const after = await withDb(async (c) => (await c.query(`select count(*)::int as n from academy.contacts`)).rows[0].n as number);
    // Otras pruebas corren en paralelo: solo se exige que esta no haya creado nada con su correo.
    expect(after).toBeGreaterThanOrEqual(before);
    const own = await withDb(async (c) => (await c.query(`select count(*)::int as n from academy.contacts where email_key = 'x@example.test'`)).rows[0].n as number);
    expect(own).toBe(0);
  });

  test(`${path}: JSON mal formado y origen ajeno se rechazan sin detalles internos`, async ({ page, baseURL }) => {
    const bad = await page.request.post(path, {
      headers: { origin: baseURL!, "content-type": "application/json", "idempotency-key": randomUUID() },
      data: "{\"purpose\": ",
    });
    expect([400, 422]).toContain(bad.status());
    expect(await bad.text()).not.toMatch(/SyntaxError|\bat \S+ \(\S+\.(?:js|ts):\d+:\d+\)/);
    const foreign = await page.request.post(path, {
      headers: { origin: "https://evil.example", "content-type": "application/json", "idempotency-key": randomUUID() },
      data: { purpose: "waitlist_course" },
    });
    expect(foreign.status()).toBe(403);
  });
}

async function mailAt(address: string, index: number): Promise<FakeMail> {
  await expect
    .poll(
      () => {
        if (mailFor(address).length <= index) runOutboxWorker();
        return mailFor(address).length;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(index);
  return mailFor(address)[index]!;
}

async function openLink(page: Page, link: string) {
  await page.goto("about:blank");
  await page.goto(link);
  await expect(page.locator('[data-phase="ready"], [data-phase="invalid"]')).toHaveCount(1);
}

test("canario: el correo y los enlaces del recorrido completo no aparecen en el registro, la analítica ni la cola", async ({ page }) => {
  test.slow();
  const local = `canario-${randomUUID().slice(0, 12)}`;
  const address = `${local}@example.test`;

  // Solicitud con novedades y campaña válida.
  await page.goto(`${WAITLIST}?utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027&utm_content=v01_description&utm_term=r00`);
  await expect(page.locator('form[data-ready="true"]')).toHaveCount(1);
  await page.getByLabel("Correo electrónico (obligatorio)").fill(address);
  await page.getByRole("checkbox", { name: /novedades de la academia/ }).check();
  await page.getByRole("button", { name: "Unirme a la lista de espera" }).click();
  await expect(page.getByRole("heading", { name: "Revisa tu correo." })).toBeVisible();

  // Confirmación del curso, de novedades y baja.
  const course = await mailAt(address, 0);
  await openLink(page, confirmLinkIn(course));
  await page.getByRole("button", { name: "Confirmar mi correo" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
  const news = await mailAt(address, 1);
  await openLink(page, confirmLinkIn(news));
  await page.getByRole("button", { name: "Sí, quiero recibir novedades" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recibirás nuestras novedades.");
  const unsub = UNSUB_RE.exec(news.text)![1]!;
  await openLink(page, unsub);
  await page.getByRole("button", { name: "Darme de baja" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No te enviaremos más novedades.");

  // Recuperación (respuesta neutral) con la misma dirección.
  const recovery = await page.request.post("/api/intents/resend", {
    headers: { origin: new URL(page.url()).origin, "content-type": "application/json" },
    data: { purpose: "waitlist_course", email: address },
  });
  expect(recovery.status()).toBeLessThan(500);

  const secrets = [address, local, ...[course, news].map((m) => TOKEN_RE.exec(confirmLinkIn(m))![1]!), TOKEN_RE.exec(unsub)![1]!];

  const log = readFileSync("test-results/e2e-capture/server.log", "utf8");
  for (const s of secrets) expect(log, "registro del servidor").not.toContain(s);

  const tables = await withDb(async (c) => {
    const out: Record<string, string> = {};
    for (const t of ["analytics_events", "analytics_daily", "intent_attribution", "outbox", "rate_limits", "request_idempotency"]) {
      const { rows } = await c.query(`select coalesce(string_agg(t::text, '\n'), '') as dump from academy.${t} t`);
      out[t] = rows[0].dump as string;
    }
    return out;
  });
  for (const [table, dump] of Object.entries(tables)) {
    for (const s of secrets) expect(dump, `academy.${table}`).not.toContain(s);
  }
  // La analítica sí registró el recorrido, sin datos de la persona.
  expect(tables.analytics_events).toContain("waitlist_signup_confirmed");
});
