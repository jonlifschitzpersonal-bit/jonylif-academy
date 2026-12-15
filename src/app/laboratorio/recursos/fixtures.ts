import { type PublicResource, publicCatalogSchema } from "@/domain/catalog/schema";

/**
 * FIXTURES FICTICIOS para revisar la biblioteca en el laboratorio local (solo `next dev`).
 * No son recursos reales ni borradores: títulos, slugs y archivos inventados. La licencia lleva el
 * marcador del laboratorio, así check:artifacts detecta si estos datos llegaran a un build.
 */
const LICENSE = "Ficticia · LAB-LOCAL-NO-PUBLICAR-4C1D";
const SHA = "0".repeat(64);

const base = {
  outcome: "Ejemplo de resultado ficticio para revisar la plantilla.",
  requirements: "Editor de texto. Datos ficticios.",
  license: LICENSE,
  tested_at: null,
  tested_versions: [],
  tutorial_url: null,
  cover: null,
} satisfies Partial<PublicResource>;

const parsed = publicCatalogSchema.parse({
  schema_version: 1,
  resources: [
    {
      ...base,
      id: "R00",
      slug: "roadmap",
      title: "Guía ficticia de laboratorio",
      description: "Mapa de ejemplo para revisar la página especial del roadmap.",
      topic: "Guía y diagnóstico",
      level: "todos",
      modules: ["M01", "M02"],
      version: "0.0.1",
      related: ["R91"],
      downloads: [],
    },
    {
      ...base,
      id: "R91",
      slug: "kit-ficticio-configuracion",
      title: "Kit ficticio de configuración",
      description: "Ejemplo inicial con instrucciones de prueba.",
      topic: "Configuración",
      level: "inicial",
      modules: ["M02"],
      version: "0.0.1",
      related: ["R91", "R92", "R99", "R00", "R92"],
      downloads: [{ format: "zip", href: "/descargas/kit-ficticio-configuracion/0.0.1/kit.zip", bytes: 17920, sha256: SHA }],
    },
    {
      ...base,
      id: "R92",
      slug: "plantilla-ficticia-agentes",
      title: "Plantilla ficticia de agentes",
      description: "Contrato de ejemplo para revisar tarjetas y filtros.",
      topic: "Agentes",
      level: "inicial",
      modules: ["M03"],
      version: "0.0.2",
      related: [],
      downloads: [],
    },
    {
      ...base,
      id: "R93",
      slug: "kit-ficticio-contexto",
      title: "Kit ficticio de contexto",
      description: "Organización de decisiones de ejemplo.",
      topic: "Contexto",
      level: "intermedio",
      modules: ["M05"],
      version: "0.0.1",
      related: ["R92"],
      downloads: [],
    },
    {
      ...base,
      id: "R94",
      slug: "starter-ficticio-aplicaciones",
      title: "Starter ficticio de aplicaciones",
      description: "Aplicación de reservas ficticia con pruebas locales.",
      topic: "Aplicaciones",
      level: "intermedio",
      modules: ["M09"],
      version: "0.0.1",
      related: [],
      downloads: [],
    },
  ],
});

export const LAB_RESOURCES = parsed.resources;
export const LAB_BASE = "/laboratorio/recursos";
