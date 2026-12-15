import { describe, expect, it } from "vitest";
import { attributionFromSearch, CAMPAIGNS, placementCode, sanitizeAttribution } from "@/domain/analytics/campaigns";

const YT = "utm_source=youtube&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027";

// AN-06: UTMs saneadas, lista cerrada, desconocido = unknown, sin IDs sensibles.
describe("AN-06 · campañas y UTMs", () => {
  it("acepta la convención canónica de S02 completa", () => {
    expect(attributionFromSearch(`?${YT}&utm_content=legacy_agents_description&utm_term=r00`)).toEqual({
      source: "youtube",
      medium: "organic_video",
      campaign: "roadmap_claude_code_2027",
      content: "legacy_agents_description",
      term: "r00",
    });
    expect(
      attributionFromSearch("utm_source=email&utm_medium=owned&utm_campaign=roadmap_claude_code_2027&utm_content=t0_pdf&utm_term=r00"),
    ).toMatchObject({ source: "email", content: "t0_pdf" });
  });

  it("normaliza mayúsculas y espacios", () => {
    expect(
      sanitizeAttribution({ source: " YouTube ", medium: "ORGANIC_VIDEO", campaign: "Roadmap_Claude_Code_2027", content: "V01_Description" }),
    ).toEqual({ source: "youtube", medium: "organic_video", campaign: "roadmap_claude_code_2027", content: "v01_description" });
  });

  it("sin UTM, o con una campaña que no está en la lista, es desconocido (null), nunca YouTube por defecto", () => {
    expect(attributionFromSearch("")).toBeNull();
    expect(attributionFromSearch("utm_source=youtube")).toBeNull();
    expect(attributionFromSearch("utm_source=youtube&utm_medium=organic_video&utm_campaign=otra")).toBeNull();
    expect(attributionFromSearch("utm_source=facebook&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027")).toBeNull();
    expect(attributionFromSearch("utm_source=email&utm_medium=organic_video&utm_campaign=roadmap_claude_code_2027")).toBeNull();
  });

  it("descarta correos, tokens, URLs, delimitadores y valores largos", () => {
    for (const bad of ["ana@example.test", "a b", "x;drop", "https://evil.test", "token-abc", "a".repeat(65), "<script>"]) {
      expect(sanitizeAttribution({ source: bad, medium: "organic_video", campaign: "roadmap_claude_code_2027" })).toBeNull();
      const kept = sanitizeAttribution({ source: "youtube", medium: "organic_video", campaign: "roadmap_claude_code_2027", content: bad, term: bad });
      expect(kept).toEqual({ source: "youtube", medium: "organic_video", campaign: "roadmap_claude_code_2027" });
    }
  });

  it("contenido o término no registrados se descartan y la campaña se conserva", () => {
    expect(attributionFromSearch(`${YT}&utm_content=video_inventado&utm_term=otra`)).toEqual({
      source: "youtube",
      medium: "organic_video",
      campaign: "roadmap_claude_code_2027",
    });
  });

  it("un parámetro repetido es ambiguo: se ignora", () => {
    expect(attributionFromSearch(`${YT}&utm_source=email`)).toBeNull();
    expect(attributionFromSearch(`${YT}&utm_content=v01_description&utm_content=v01_pinned`)).not.toHaveProperty("content");
  });

  it("alias histórico: medium «organic» se lee como organic_video", () => {
    expect(attributionFromSearch("utm_source=youtube&utm_medium=organic&utm_campaign=roadmap_claude_code_2027")?.medium).toBe(
      "organic_video",
    );
  });

  it("los valores registrados son códigos legibles: sin datos personales ni IDs de video (que van aparte)", () => {
    for (const c of CAMPAIGNS) {
      for (const v of [c.source, c.campaign, ...c.mediums, ...c.contents, ...c.terms]) {
        expect(v).toMatch(/^[a-z0-9_]{1,64}$/);
      }
    }
  });

  it("código de pieza para el reporte", () => {
    expect(placementCode(null)).toBe("unknown");
    expect(placementCode({ source: "youtube", content: "legacy_agents_pinned" })).toBe("legacy_agents");
    expect(placementCode({ source: "youtube", content: "v01_description" })).toBe("v01");
    expect(placementCode({ source: "youtube" })).toBe("youtube_sin_contenido");
    expect(placementCode({ source: "email", content: "t0_pdf" })).toBe("email_t0_pdf");
  });
});
