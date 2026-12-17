# Rendimiento de laboratorio (DEV-14)

Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.
Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.

- **fecha:** 2026-12-17T18:29:17.329Z
- **commit:** 3ee3bc1
- **lighthouse:** 13.8.0
- **chrome:** Chrome/160.0.8195.19
- **node:** v24.24.0
- **cpu:** Intel(R) Core(TM) i7-9700 CPU @ 3.00GHz × 8
- **memoriaGiB:** 16
- **corridas:** 3
- **limitacion:** simulada (Lighthouse por defecto): móvil con CPU ×4 y red 4G lenta; escritorio con la config desktop
- **next:** 16.5.1

Mediana de las corridas (mín–máx entre paréntesis cuando difieren).

| Ruta | Modo | Perf. | Acces. | Buenas pr. | SEO | LCP ms | CLS | TBT ms | FCP ms | JS KiB | Total KiB |
|---|---|---|---|---|---|---|---|---|---|---|---|
| inicio | móvil | 100 (97–100) | 100 | 100 | 66 | 779 (774–813) | 0 | 43 (36–200) | 779 (774–813) | 153.2 | 300.8 |
| inicio | escritorio | 100 | 100 | 100 | 66 | 228 (227–230) | 0 | 0 | 228 (227–230) | 153.2 | 300.8 |
| curso | móvil | 100 | 100 | 100 | 66 | 918 (918–920) | 0 | 34 (32–54) | 918 (918–920) | 151.3 | 302.1 |
| curso | escritorio | 100 | 100 | 100 | 66 | 300 (298–301) | 0 | 0 | 265 (261–269) | 151.3 | 302.1 |
| ayuda | móvil | 100 | 100 | 100 | 66 | 769 (769–771) | 0 | 32 (30–32) | 769 (769–771) | 148.8 | 292.4 |
| ayuda | escritorio | 100 | 100 | 100 | 66 | 224 (217–233) | 0 | 0 | 224 (217–233) | 148.8 | 292.4 |
| formulario | móvil | 100 | 100 | 100 | 66 | 774 (770–785) | 0 | 24 (22–34) | 774 (770–785) | 246.3 | 391.8 |
| formulario | escritorio | 100 | 100 | 100 | 66 | 216 (216–218) | 0 | 0 | 216 (216–218) | 246.3 | 394.4 |

Sin medir (no aplica en este build):
- biblioteca: sin recursos publicados la ruta responde 404 (ADR-0008).
- roadmap (R00): R00 en borrador: la landing responde 404 (DEV-11).
- 404: Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común.
