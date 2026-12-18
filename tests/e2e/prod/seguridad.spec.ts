import { expect, test } from "@playwright/test";

/**
 * DEV-14 (P04 §8, QA-04 y QA-14): revisión de seguridad del build de producción con la configuración por defecto.
 * Acceso directo a archivos del repo, del build y privados; cabeceras y política de contenido; mapas de fuente;
 * reflejo de entradas. Un escaneo limpio no certifica seguridad: complementa la revisión del grafo y de artefactos.
 */
const PUBLIC_PAGES = ["/", "/curso/claude-code", "/ayuda", "/privacidad", "/terminos"] as const;

/** Rutas que nunca deben servir contenido: secretos, código, migraciones, fixtures, informes, build y harness. */
const NEVER_SERVED = [
  "/.env",
  "/.env.local",
  "/.env.example",
  "/.git/config",
  "/package.json",
  "/package-lock.json",
  "/next.config.ts",
  "/src/server/env.ts",
  "/src/content/catalog.public.json",
  "/catalog.public.json",
  "/db/migrations/0001_captacion_inicial.sql",
  "/tests/fixtures/delivery/R00/0.0.0-fixture/guia-fixture.html",
  "/docs/progress/backlog-status.md",
  "/reports/analitica.csv",
  "/test-results/e2e-capture/db.json",
  "/private/catalog.internal.json",
  "/.next/server/app/page.js",
  "/_next/server/app/page.js",
  "/_next/static/%2e%2e/server/app/page.js",
  "/_next/static/..%2f..%2fserver/app/page.js",
  "/_next/BUILD_ID",
  "/_next/required-server-files.json",
  "/laboratorio",
  "/laboratorio/flujos",
  "/laboratorio/flujos/confirmar",
  "/laboratorio/flujos/entrega",
  "/laboratorio/recursos",
  "/laboratorio/legal",
] as const;

/** Configuración o material del servidor que nunca debe llegar al navegador (también en el código del cliente). */
const SERVER_LEAK = /DATABASE_URL|RATE_LIMIT_SECRET|OUTBOX_ENCRYPTION_KEY|RESEND_API_KEY|postgres:\/\/|create table|LAB-LOCAL-NO-PUBLICAR|FIXTURE-ENTREGA-R00/i;
/** Además, contenido de archivos del repo (package.json). Solo para respuestas que no son código del cliente. */
const LEAK = new RegExp(`${SERVER_LEAK.source}|"dependencies"\\s*:`, "i");
/** Traza de error de Node o rutas internas en una respuesta. */
const STACK = /\bat \S+ \(\S+\.(?:js|ts):\d+:\d+\)|node_modules\/|\.next\/server/;

for (const path of NEVER_SERVED) {
  test(`acceso directo a ${path}: 404 y sin contenido interno`, async ({ request }) => {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(404);
    expect(await res.text()).not.toMatch(LEAK);
  });
}

test("las APIs no responden a GET ni exponen nada", async ({ request }) => {
  for (const path of ["/api/intents", "/api/intents/resend", "/api/confirm", "/api/preferences", "/api/events"]) {
    const res = await request.get(path);
    expect([404, 405], path).toContain(res.status());
    expect(await res.text()).not.toMatch(LEAK);
  }
});

for (const path of [...PUBLIC_PAGES, "/no-existe"]) {
  test(`${path}: cabeceras de seguridad y política de contenido propia`, async ({ request }) => {
    const res = await request.get(path);
    const h = res.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
    const csp = h["content-security-policy"] ?? "";
    for (const directive of [
      "default-src 'self'",
      "font-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(csp, directive).toContain(directive);
    }
    // Ningún origen externo permitido en ninguna directiva.
    expect(csp).not.toMatch(/https?:|\*/);
  });
}

test("la política de contenido no bloquea nada del propio sitio (sin violaciones al navegar)", async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  for (const path of [...PUBLIC_PAGES, "/no-existe"]) {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp), path).toEqual([]);
  }
});

test("scripts del cliente: sin mapas de fuente ni referencias a ellos, y con caché inmutable", async ({ page, request }) => {
  const scripts = new Set<string>();
  for (const path of PUBLIC_PAGES) {
    await page.goto(path);
    for (const src of await page.locator("script[src]").evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).src))) {
      scripts.add(src);
    }
  }
  expect(scripts.size).toBeGreaterThan(0);
  for (const src of scripts) {
    const res = await request.get(src);
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("immutable");
    const body = await res.text();
    expect(body, src).not.toContain("sourceMappingURL");
    expect(body, src).not.toMatch(SERVER_LEAK);
    expect((await request.get(`${src}.map`)).status(), `${src}.map`).toBe(404);
  }
});

test("las páginas no reflejan entradas de la URL como HTML", async ({ page }) => {
  const payload = `"><img src=x onerror="window.__xss=1"><script>window.__xss=1</script>`;
  for (const url of [
    `/curso/claude-code?q=${encodeURIComponent(payload)}`,
    `/ayuda?utm_source=${encodeURIComponent(payload)}`,
    `/no-existe/${encodeURIComponent(payload)}`,
  ]) {
    const res = await page.goto(url);
    expect(await res!.text()).not.toContain("<img src=x");
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
    await expect(page.locator("img[src='x']")).toHaveCount(0);
  }
});

test("métodos inesperados sobre páginas no fallan ni exponen errores (son estáticas: no hay nada que modificar)", async ({ request }) => {
  for (const path of PUBLIC_PAGES) {
    const res = await request.fetch(path, { method: "DELETE" });
    expect(res.status(), path).toBeLessThan(500);
    const body = await res.text();
    expect(body).not.toMatch(STACK);
  }
});
