import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { CAPTURE_NOTICE_VERSION } from "../../../src/content/capture";
import { buildHasAnalytics } from "../helpers";
import { confirmLinkIn, mailFor, runOutboxWorker, withDb } from "./db";

/**
 * DEV-13 de punta a punta con la analítica encendida EN EL SERVIDOR (build de siempre, sin eventos del navegador).
 * Las pruebas corren en paralelo sobre la misma base: cada una usa un contenido de campaña que ninguna otra usa,
 * para contar exactamente sus propios eventos.
 */
const WAITLIST = "/curso/claude-code/lista-de-espera";
const campaign = (content: string) => ({
  source: "youtube",
  medium: "organic_video",
  campaign: "roadmap_claude_code_2027",
  content,
  term: "r00",
});

async function countEvents(content: string) {
  return withDb(async (c) => {
    const { rows } = await c.query<{ event_name: string; n: number }>(
      `select event_name, count(*)::int as n from academy.analytics_events where utm_content = $1 group by 1`,
      [content],
    );
    return Object.fromEntries(rows.map((r) => [r.event_name, r.n]));
  });
}

test.describe("analítica con backend real (servidor encendido)", () => {
  test("solicitud con campaña → una solicitud; replay y otro pedido no suman; confirmar con el botón → una confirmación", async ({
    page,
    baseURL,
  }) => {
    const content = "legacy_tokens_pinned";
    const address = `a-${randomUUID().slice(0, 8)}@example.test`;
    const key = randomUUID();
    const post = (k: string, body: Record<string, unknown>) =>
      page.request.post("/api/intents", {
        headers: { origin: baseURL!, "content-type": "application/json", "idempotency-key": k },
        data: { purpose: "waitlist_course", email: address, marketing: false, notice_version: CAPTURE_NOTICE_VERSION, ...body },
      });
    expect((await post(key, { campaign: campaign(content) })).status()).toBe(202);
    expect((await post(key, { campaign: campaign(content) })).status()).toBe(202);
    expect((await post(randomUUID(), { campaign: campaign(content) })).status()).toBe(202);
    // Una campaña mal formada no frena la solicitud (se descarta).
    expect((await post(randomUUID(), { campaign: { source: "x".repeat(500) } })).status()).toBe(202);
    expect(await countEvents(content)).toEqual({ waitlist_signup_requested: 1 });

    await expect
      .poll(() => {
        if (mailFor(address).length === 0) runOutboxWorker();
        return mailFor(address).length;
      }, { timeout: 15_000 })
      .toBeGreaterThan(0);
    await page.goto(confirmLinkIn(mailFor(address)[0]!));
    await page.getByRole("button", { name: "Confirmar mi correo" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ya estás en la lista de espera.");
    expect(await countEvents(content)).toEqual({ waitlist_signup_requested: 1, waitlist_signup_confirmed: 1 });

    const stored = await withDb(async (c) =>
      (
        await c.query(
          `select a.utm_source, a.utm_content from academy.intent_attribution a
             join academy.intents i on i.id = a.intent_id join academy.contacts ct on ct.id = i.contact_id
            where ct.email_key = $1`,
          [address],
        )
      ).rows,
    );
    expect(stored).toEqual([{ utm_source: "youtube", utm_content: content }]);
  });

  test("POST /api/events: registra un evento válido con la hora y el entorno del servidor; rechaza lo demás", async ({ page, baseURL }) => {
    const content = "legacy_install_pinned";
    const send = (data: unknown, headers: Record<string, string> = {}) =>
      page.request.post("/api/events", { headers: { origin: baseURL!, "content-type": "application/json", ...headers }, data });
    const ok = await send({ v: 1, name: "home_view", page: "home", campaign: campaign(content) });
    expect(ok.status()).toBe(204);
    expect((await send({ v: 1, name: "home_view", page: "home", campaign: campaign(content) }, { origin: "https://evil.example" })).status()).toBe(403);
    expect((await send({ v: 1, name: "roadmap_request", page: "roadmap", campaign: campaign(content) })).status()).toBe(400);
    expect((await send({ v: 1, name: "home_view", page: "home", path: "/confirmar", campaign: campaign(content) })).status()).toBe(400);
    expect((await send({ v: 1, name: "roadmap_view", page: "roadmap", resource: { id: "R00", version: "0.1.0" }, campaign: campaign(content) })).status()).toBe(400);
    const rows = await withDb(async (c) =>
      (await c.query(`select event_name, emitter, environment, page_key from academy.analytics_events where utm_content = $1`, [content])).rows,
    );
    expect(rows).toEqual([{ event_name: "home_view", emitter: "client", environment: "ci", page_key: "home" }]);
  });

  test("con el servidor encendido pero el build sin analítica, el navegador no envía eventos", async ({ page }) => {
    test.skip(await buildHasAnalytics(page), "Build con analítica del navegador: esta prueba es para el build por defecto");
    const calls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/api/events")) calls.push(r.url());
    });
    await page.goto(`${WAITLIST}?utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027`);
    await page.goto("/curso/claude-code");
    await page.waitForLoadState("networkidle");
    expect(calls).toEqual([]);
  });
});
