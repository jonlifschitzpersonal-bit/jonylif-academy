import { describe, expect, it } from "vitest";
import { helpItems } from "@/content/help";
import { PUBLIC_CONTACT_EMAIL } from "@/content/contact";
import { LEGAL_TEXTS, approvedLegalSlugs, privacyCovers } from "@/content/legal";
import { privacyHref } from "@/server/privacy";
import { indexableRoutes, robotsRules, sitemapUrls } from "@/domain/seo";
import { publicResource } from "../fixtures/catalog";

const OFF = { indexing: false, origin: "http://localhost:3000" };
const ON = { indexing: true, origin: "https://academia.example" };

describe("rutas indexables", () => {
  it("sin recursos ni legales aprobados: inicio, curso y ayuda", () => {
    expect(indexableRoutes([], [])).toEqual(["/", "/curso/claude-code", "/ayuda"]);
  });

  it("con recursos publicados agrega biblioteca, roadmap y fichas; legales solo si están aprobadas", () => {
    const roadmap = publicResource({ id: "R00", slug: "roadmap" });
    const kit = publicResource({ id: "R91", slug: "kit-sintetico" });
    expect(indexableRoutes([roadmap, kit], ["privacidad"])).toEqual([
      "/",
      "/curso/claude-code",
      "/ayuda",
      "/recursos",
      "/recursos/roadmap",
      "/recursos/kit-sintetico",
      "/privacidad",
    ]);
  });
});

describe("sitemap y robots", () => {
  it("sin indexación aprobada: sitemap vacío y robots bloquea todo, sin sitemap", () => {
    expect(sitemapUrls(OFF, ["/", "/ayuda"])).toEqual([]);
    expect(robotsRules(OFF)).toEqual({ rules: [{ userAgent: "*", disallow: "/" }] });
  });

  it("con indexación: URLs absolutas del dominio aprobado", () => {
    expect(sitemapUrls(ON, ["/", "/ayuda"])).toEqual(["https://academia.example/", "https://academia.example/ayuda"]);
    expect(robotsRules(ON).sitemap).toBe("https://academia.example/sitemap.xml");
  });
});

describe("legales y ayuda", () => {
  it("v1 de privacidad y términos aprobadas (ADR-0026), con el contacto público y sin notas de revisión", () => {
    expect(approvedLegalSlugs()).toEqual(["privacidad", "terminos"]);
    for (const text of Object.values(LEGAL_TEXTS)) {
      const body = JSON.stringify(text);
      expect(body).toContain(PUBLIC_CONTACT_EMAIL);
      expect(body).not.toMatch(/REVISIÓN LEGAL|\[[A-ZÁÉÍÓÚ ]+\]|borrador|maqueta/i);
    }
  });

  it("la privacidad v1 cubre solo el sitio: no habilita formularios ni analítica", () => {
    expect(privacyCovers("sitio")).toBe(true);
    expect(privacyCovers("captacion")).toBe(false);
    expect(privacyCovers("analitica")).toBe(false);
    expect(privacyHref()).toBeUndefined();
  });

  it("la ayuda no ofrece acciones que todavía no existen", () => {
    const text = JSON.stringify(helpItems({ hasResources: false }));
    expect(text).not.toMatch(/enlace|recuperar|contacto|@/i);
    expect(helpItems({ hasResources: true }).map((q) => q.id)).toContain("ayuda-descarga");
  });

  it("DEV-10: con la lista de espera abierta, la ayuda explica cómo pedir otro enlace (sin contacto inventado)", () => {
    const item = helpItems({ hasResources: false, recovery: true }).find((q) => q.id === "ayuda-enlace");
    expect(item?.link).toEqual({ href: "/curso/claude-code/lista-de-espera?recuperar=1", label: "Solicitar otro enlace" });
    expect(JSON.stringify(item)).not.toMatch(/@|contacto/i);
  });
});
