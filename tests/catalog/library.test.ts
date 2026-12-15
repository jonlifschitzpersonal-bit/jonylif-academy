import { describe, expect, it } from "vitest";
import {
  detailResources,
  filterResources,
  formatBytes,
  hasActiveFilters,
  normalize,
  parseLibraryParams,
  relatedOf,
  resourceHref,
  topicsOf,
} from "@/domain/catalog/library";

const R = (id: string, title: string, topic: string, level: string, related: string[] = [], description = "") => ({
  id,
  slug: `s-${id.toLowerCase()}`,
  title,
  description,
  topic,
  level,
  related,
});

const ALL = [
  R("R00", "Guía de inicio", "Guía y diagnóstico", "todos"),
  R("R01", "Kit de configuración", "Configuración", "inicial", ["R01", "R02", "R77", "R02", "R00"]),
  R("R02", "Plantilla de agentes", "Agentes", "inicial", [], "Contrato con límites claros"),
  R("R03", "Kit de contexto", "Contexto", "intermedio"),
];
const TOPICS = topicsOf(ALL);
const parse = (p: Record<string, string | string[]>) => parseLibraryParams(p, TOPICS);

describe("búsqueda y filtros de la biblioteca", () => {
  it("normaliza acentos y mayúsculas", () => {
    expect(normalize("  Configuración ÁGIL ")).toBe("configuracion agil");
  });

  it("busca en título y descripción sin distinguir acentos", () => {
    expect(filterResources(ALL, parse({ q: "CONFIGURACION" })).map((r) => r.id)).toEqual(["R01"]);
    expect(filterResources(ALL, parse({ q: "límites" })).map((r) => r.id)).toEqual(["R02"]);
  });

  it("combina filtros con AND", () => {
    expect(filterResources(ALL, parse({ q: "kit", nivel: "inicial" })).map((r) => r.id)).toEqual(["R01"]);
    expect(filterResources(ALL, parse({ tema: "Agentes", nivel: "intermedio" }))).toEqual([]);
  });

  it("un recurso para todos los niveles coincide con cualquier nivel", () => {
    expect(filterResources(ALL, parse({ nivel: "intermedio" })).map((r) => r.id)).toEqual(["R00", "R03"]);
  });

  it("ignora parámetros desconocidos o inválidos y recorta la búsqueda", () => {
    expect(parse({ tema: "Inventada", nivel: "experto" })).toEqual({ q: "", topic: null, level: null });
    expect(parse({ tema: "contexto" }).topic).toBe("Contexto");
    expect(parse({ q: ["  hola ", "otra"] }).q).toBe("hola");
    expect(parse({ q: "x".repeat(500) }).q).toHaveLength(100);
    expect(hasActiveFilters(parse({}))).toBe(false);
  });

  it("las temáticas salen de los recursos publicados, sin duplicados", () => {
    expect(TOPICS).toEqual(["Agentes", "Configuración", "Contexto", "Guía y diagnóstico"]);
  });
});

describe("enlaces y relacionados", () => {
  it("el roadmap tiene ruta propia y no usa la plantilla de ficha", () => {
    expect(resourceHref(ALL[0]!, "/recursos")).toBe("/recursos/roadmap");
    expect(resourceHref(ALL[1]!, "/recursos")).toBe("/recursos/s-r01");
    expect(detailResources(ALL).map((r) => r.id)).toEqual(["R01", "R02", "R03"]);
  });

  it("relacionados: solo publicados, sin el actual ni duplicados", () => {
    expect(relatedOf(ALL[1]!, ALL).map((r) => r.id)).toEqual(["R02", "R00"]);
    expect(relatedOf(ALL[2]!, ALL)).toEqual([]);
  });

  it("tamaños legibles", () => {
    expect(formatBytes(900)).toBe("900 B");
    expect(formatBytes(17920)).toBe("17,5 KiB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3,0 MiB");
  });
});
