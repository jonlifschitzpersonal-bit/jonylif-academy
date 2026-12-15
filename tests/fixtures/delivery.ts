import { fileURLToPath } from "node:url";
import type { Delivery } from "@/domain/catalog/delivery";

/**
 * Entrega SINTÉTICA de R00 para pruebas (DEV-11). Los archivos viven en tests/fixtures/delivery/ (fuera de
 * public/ y del build), llevan el marcador FIXTURE-ENTREGA-R00-NO-PUBLICAR y sus checksums son conocidos.
 * Nunca son los archivos reales del roadmap.
 */
export const FIXTURE_MARKER = "FIXTURE-ENTREGA-R00-NO-PUBLICAR";
export const FIXTURE_DIR = fileURLToPath(new URL("./delivery/", import.meta.url));

export const FIXTURE_DELIVERY: Delivery = {
  id: "R00",
  version: "0.0.0-fixture",
  pdf: { file: "guia-fixture.pdf", bytes: 631, sha256: "0847589dff0a61e47399f78d73a9f5d4a40f34d11a8b0bcbad51f44583078e3d" },
  html: { file: "guia-fixture.html", bytes: 682, sha256: "7ed0cc8a6e15916890fe0cc8277ec24411812d07dee0c94221317c38bc09f27e" },
};

/** Variables de entorno con la entrega abierta (la carpeta debe ser absoluta; las pruebas inyectan el storage). */
export const DELIVERY_ENV = {
  ROADMAP_DELIVERY_ENABLED: "true",
  STORAGE_MODE: "filesystem",
  DELIVERY_FILES_DIR: FIXTURE_DIR,
} as const;
