import { describe, expect, it } from "vitest";
import { FOOTER_NAV, PRIMARY_NAV, enabledItems } from "@/content/site-nav";

describe("navegación: solo destinos operativos", () => {
  it("hoy no hay ningún destino habilitado (las rutas llegan en DEV-05 a DEV-07)", () => {
    expect(enabledItems(PRIMARY_NAV)).toEqual([]);
    expect(enabledItems(FOOTER_NAV)).toEqual([]);
  });

  it("la lista de espera depende del gate de Captación", () => {
    const cta = PRIMARY_NAV.find((i) => i.kind === "cta");
    expect(cta?.enabledBy).toMatch(/Captación/);
    expect(cta?.enabled).toBe(false);
  });
});
