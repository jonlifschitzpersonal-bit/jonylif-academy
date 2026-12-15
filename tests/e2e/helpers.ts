import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Anchos exigidos por el handoff (component-contracts.md, P02 §4.2). */
export const WIDTHS = [320, 360, 390, 768, 1024, 1440] as const;

export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `overflow horizontal: ${scrollWidth}px > ${innerWidth}px`).toBeLessThanOrEqual(innerWidth);
}

/** axe-core con reglas WCAG 2.x A/AA (incluye contraste). No reemplaza la auditoría manual de DEV-14. */
export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}

/** Registra pedidos a otros orígenes y errores de consola. */
export function watchPage(page: Page, origin: string) {
  const external: string[] = [];
  const consoleErrors: string[] = [];
  page.on("request", (req) => {
    const url = req.url();
    if (!url.startsWith(origin) && !url.startsWith("data:")) external.push(url);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  return { external, consoleErrors };
}

export function shotPath(name: string) {
  return `test-results/screenshots/${name}.png`;
}

/**
 * Slugs y títulos del catálogo privado, para comprobar que ningún borrador se sirve.
 * Solo en local: en CI no hay catálogo privado y los tests que lo usan se omiten.
 */
export function privateDrafts(): { slug: string; title: string }[] | null {
  const path =
    process.env.PRIVATE_CATALOG_PATH ??
    resolve(process.cwd(), "../jonylif-academy/04_diseno_ux_ui/S04_P05_handoff_v0.1.0/private/catalog.internal.json");
  if (!existsSync(path)) return null;
  const data = JSON.parse(readFileSync(path, "utf8")) as { resources?: { slug: string; title: string }[] };
  return (data.resources ?? []).map((r) => ({ slug: r.slug, title: r.title }));
}

/**
 * ¿El build incluye el envío de eventos del navegador? (DEV-13: se decide al construir con ANALYTICS_ENABLED).
 * Mira los scripts del inicio, que siempre lleva la vista medida.
 */
export async function buildHasAnalytics(page: Page): Promise<boolean> {
  await page.goto("/");
  const scripts = await page.locator("script[src]").evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).src));
  for (const src of scripts) if ((await (await page.request.get(src)).text()).includes("/api/events")) return true;
  return false;
}
