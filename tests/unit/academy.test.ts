import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ILLUSTRATIONS } from "@/components/art/illustrations";
import { COURSE_FAQ, HOME_FAQ, PROGRAM, RESOURCES_FAQ_ID, faqFor } from "@/content/academy";

describe("programa del curso", () => {
  const modules = PROGRAM.flatMap((l) => l.modules);

  it("4 niveles y 11 módulos M01–M11 en orden, agrupados como en el prototipo", () => {
    expect(PROGRAM.map((l) => l.modules.length)).toEqual([3, 3, 2, 3]);
    expect(modules.map((m) => m.id)).toEqual(Array.from({ length: 11 }, (_, i) => `M${String(i + 1).padStart(2, "0")}`));
  });

  // Fuente: programa académico vigente del paquete privado. En CI (sin paquete) se omite.
  const programPath = resolve(process.cwd(), "../jonylif-academy/00_estrategia/02_programa_academico_claude_code.md");
  // Renombres que aprobó el propietario el 2026-12-17 para no repetir «agentes» (ADR-0025): título del programa → título
  // del sitio. Cuando el programa se actualice, la prueba falla y la excepción se borra.
  const RENAMED: Record<string, [string, string]> = {
    M04: ["Construye equipos de agentes", "Coordina varios agentes"],
    M06: ["Crea agentes que se corrigen solos", "Haz que el trabajo se corrija solo"],
    M07: ["Consigue agentes más confiables", "Haz tu sistema más confiable"],
    M08: ["Mide y mejora tus agentes", "Mide y mejora los resultados"],
  };
  it.skipIf(!existsSync(programPath))("los títulos coinciden con el programa académico vigente, salvo los renombres aprobados", () => {
    const md = readFileSync(programPath, "utf8");
    const titles = [...md.matchAll(/^### Módulo (\d{2}) — (.+)$/gm)].map((m) => [`M${m[1]}`, m[2]!.trim()]);
    const expected = titles.map(([id, title]) => {
      const renamed = RENAMED[id!];
      if (!renamed) return [id, title];
      expect(title, `${id}: el programa ya cambió; borrar la excepción`).toBe(renamed[0]);
      return [id, renamed[1]];
    });
    expect(modules.map((m) => [m.id, m.title])).toEqual(expected);
  });
});

describe("FAQ", () => {
  it("sin recursos aprobados se omite la pregunta que los menciona", () => {
    expect(faqFor(HOME_FAQ, false).map((q) => q.id)).not.toContain(RESOURCES_FAQ_ID);
    expect(faqFor(COURSE_FAQ, true).map((q) => q.id)).toContain(RESOURCES_FAQ_ID);
  });

  it("ninguna respuesta promete fecha, precio o plazas", () => {
    const text = COURSE_FAQ.map((q) => q.answer).join(" ");
    expect(text).not.toMatch(/\b20\d\d\b|€|\$|plazas? (limitadas|disponibles)/i);
  });
});

describe("ilustraciones", () => {
  it("«clases» no muestra un botón de play: no hay vídeo autorizado (P02 §5.2)", () => {
    expect(ILLUSTRATIONS.clases).not.toMatch(/<polygon/);
  });

  for (const [name, svg] of Object.entries(ILLUSTRATIONS)) {
    it(`${name}: SVG estático, decorativo y sin fuentes del sistema`, () => {
      expect(svg.startsWith('<svg aria-hidden="true" focusable="false"')).toBe(true);
      expect(svg).toMatch(/viewBox="/);
      expect(svg).not.toMatch(/<script|\son[a-z]+=|href=|<foreignObject|javascript:/i);
      expect(svg).not.toMatch(/font-family/);
      // Texto visible de la figura: sin años (no hay fechas confirmadas).
      const visible = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]).join(" ");
      expect(visible).not.toMatch(/\b20\d\d\b/);
    });
  }
});
