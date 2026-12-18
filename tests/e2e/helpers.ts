import { existsSync, readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { privateCatalogPath } from "../../scripts/lib/private-paths.ts";
import publicCatalog from "../../src/content/catalog.public.json" with { type: "json" };

/** Anchos exigidos por el handoff (component-contracts.md, P02 §4.2). */
export const WIDTHS = [320, 360, 390, 768, 1024, 1440] as const;

export async function expectNoHorizontalOverflow(page: Page) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `overflow horizontal: ${scrollWidth}px > ${innerWidth}px`).toBeLessThanOrEqual(innerWidth);
}

/** axe-core con reglas WCAG 2.0, 2.1 y 2.2 A/AA (incluye contraste y tamaño de objetivo desde DEV-14). Detecta, no certifica. */
export async function expectNoAxeViolations(page: Page) {
  // Medir el estado final, no uno intermedio: el botón pasa de deshabilitado a habilitado (o a hover) con una
  // transición de color de 0,15 s y axe llegó a medir los colores a mitad de camino (DEV-14).
  // Las animaciones finitas se llevan a su final en vez de esperarlas: el estado medido es el mismo, y el ciclo de la
  // metodología de la portada dura ~35 s (DEV-19). Una animación infinita (p. ej. un indicador de carga) no tiene
  // final y queda como está.
  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      if (a.effect?.getTiming().iterations !== Infinity) a.finish();
    }
  });
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"]).analyze();
  const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary, summary.join("\n")).toEqual([]);
}

/**
 * WebKit de Playwright, como Safari con la preferencia del sistema apagada, no enfoca enlaces con el teclado
 * (ni Tab ni Option+Tab en Windows): solo botones y campos. Es del navegador, no del sitio. Las pruebas que
 * recorren enlaces con Tab se omiten ahí y quedan para la revisión manual en Safari real (DEV-14, QA-07).
 */
export const LINKS_NOT_TABBABLE = "WebKit no enfoca enlaces con el teclado: se revisa a mano en Safari real";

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
  const path = privateCatalogPath();
  if (!existsSync(path)) return null;
  const data = JSON.parse(readFileSync(path, "utf8")) as { resources?: { id: string; slug: string; title: string }[] };
  const published = new Set(publicCatalog.resources.map((r) => r.id));
  return (data.resources ?? []).filter((r) => !published.has(r.id)).map((r) => ({ slug: r.slug, title: r.title }));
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
