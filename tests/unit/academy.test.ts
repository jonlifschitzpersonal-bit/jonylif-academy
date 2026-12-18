import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SCENES } from "@/components/art/scenes";
import { COURSE_FAQ, COURSE_INCLUDES, COURSE_RESULTS, HOME_FAQ, HOME_RESULTS, PROGRAM, RESOURCES_FAQ_ID, faqFor } from "@/content/academy";

describe("programa del curso", () => {
  const modules = PROGRAM.flatMap((l) => l.modules);

  it("4 niveles y 11 módulos M01–M11 en orden, agrupados como en el prototipo", () => {
    expect(PROGRAM.map((l) => l.modules.length)).toEqual([3, 3, 2, 3]);
    expect(modules.map((m) => m.id)).toEqual(Array.from({ length: 11 }, (_, i) => `M${String(i + 1).padStart(2, "0")}`));
  });

  // Fuente: programa académico vigente del paquete privado. En CI (sin paquete) se omite.
  const programPath = resolve(process.cwd(), "../jonylif-academy/00_estrategia/02_programa_academico_claude_code.md");
  // Los renombres de ADR-0025 (2026-12-17) ya están en el programa: no quedan excepciones.
  it.skipIf(!existsSync(programPath))("los títulos coinciden con el programa académico vigente", () => {
    const md = readFileSync(programPath, "utf8");
    const titles = [...md.matchAll(/^### Módulo (\d{2}) — (.+)$/gm)].map((m) => [`M${m[1]}`, m[2]!.trim()]);
    expect(modules.map((m) => [m.id, m.title])).toEqual(titles);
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

describe("gráficos: ventanas oscuras (ADR-0027)", () => {
  it("«proyecto» no muestra un botón de play: no hay vídeo autorizado (P02 §5.2)", () => {
    expect(SCENES.proyecto.art).not.toMatch(/<polygon/);
  });

  for (const [name, scene] of Object.entries(SCENES)) {
    it(`${name}: dibujo estático, con descripción, sin texto ni colores sueltos`, () => {
      const svg = scene.icon + scene.art;
      expect(scene.label.length).toBeGreaterThan(20);
      expect(svg).not.toMatch(/<script|\son[a-z]+=|href=|<foreignObject|javascript:|<style/i);
      // Sin texto dentro del dibujo: nada que parezca un dato o una fecha, ni letras del sistema.
      expect(svg).not.toMatch(/<text|font-family/);
      // Los colores salen de las clases w-* (tokens).
      expect(svg).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|style=/i);
    });
  }

  it("tres ventanas juntas van siempre en orden cian, amarillo y coral", () => {
    for (const list of [HOME_RESULTS, COURSE_RESULTS, COURSE_INCLUDES]) {
      expect(list.map((f) => SCENES[f.scene].hue)).toEqual(["cyan", "yellow", "coral"]);
    }
  });
});
