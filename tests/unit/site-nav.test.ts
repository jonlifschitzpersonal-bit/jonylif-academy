import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { INSTRUCTOR } from "@/content/academy";
import { LEGAL_TEXTS } from "@/content/legal";
import { publicCatalog } from "@/content/public-catalog";
import { FOOTER_NAV, PRIMARY_NAV, enabledItems } from "@/content/site-nav";

const HOME_SECTIONS = resolve(process.cwd(), "src/components/home/HomeSections.tsx");

/** Página del App Router que sirve una ruta, o null si no existe. */
function pageFor(path: string) {
  const file = resolve(process.cwd(), "src/app", `.${path}`, "page.tsx");
  return existsSync(file) ? file : null;
}

describe("navegación: solo destinos operativos", () => {
  it("habilitados hoy: Formación, Recursos y Sobre mí en el header; Formación, Recursos, Ayuda y los legales en el footer", () => {
    expect(enabledItems(PRIMARY_NAV).map((i) => i.label)).toEqual(["Formación", "Recursos gratuitos", "Sobre mí"]);
    expect(enabledItems(FOOTER_NAV).map((i) => i.label)).toEqual(["Formación", "Recursos", "Ayuda", "Privacidad", "Términos"]);
  });

  it("un enlace legal solo se habilita con su texto aprobado", () => {
    for (const slug of ["privacidad", "terminos"] as const) {
      const item = FOOTER_NAV.find((i) => i.href === `/${slug}`);
      expect(item?.enabled).toBe(LEGAL_TEXTS[slug] !== null);
    }
  });

  it("cada ítem habilitado apunta a una página que existe (y el ancla, a una sección real)", () => {
    for (const item of [...enabledItems(PRIMARY_NAV), ...enabledItems(FOOTER_NAV)]) {
      const [path, hash] = item.href.split("#");
      const file = pageFor(path === "/" ? "" : path!);
      expect(file, item.href).not.toBeNull();
      if (hash) {
        expect(hash).toBe(INSTRUCTOR.anchor);
        // Desde DEV-23 la sección del instructor de la portada vive en HomeSections: la página tiene que usarlo.
        const page = readFileSync(file!, "utf8");
        const source = page.includes("<HomeSections") ? readFileSync(HOME_SECTIONS, "utf8") : page;
        expect(source, item.href).toContain("id={INSTRUCTOR.anchor}");
      }
    }
  });

  it("la lista de espera depende del gate de Captación y sigue deshabilitada", () => {
    const cta = PRIMARY_NAV.find((i) => i.kind === "cta");
    expect(cta?.enabledBy).toMatch(/Captación/);
    expect(cta?.enabled).toBe(false);
  });

  it("la biblioteca se enlaza solo si hay algún recurso aprobado; la lista de espera sigue deshabilitada", () => {
    const library = [...PRIMARY_NAV, ...FOOTER_NAV].filter((i) => i.href === "/recursos");
    expect(library).toHaveLength(2);
    for (const item of library) expect(item.enabled).toBe(publicCatalog.resources.length > 0);
    const labels = [...enabledItems(PRIMARY_NAV), ...enabledItems(FOOTER_NAV)].map((i) => i.label);
    expect(labels).not.toContain("Lista de espera");
  });
});
