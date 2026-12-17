# Rendimiento de laboratorio (DEV-14)

Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.
Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.

- **fecha:** 2026-12-17T16:49:42.581Z
- **commit:** 16d394a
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
| inicio | móvil | 95 (95–98) | 100 | 100 | 66 | 932 (924–1045) | 0 | 235 (159–247) | 932 (924–1045) | 206.6 | 358.9 |
| inicio | escritorio | 100 | 100 | 100 | 66 | 280 (276–300) | 0 (0–0.002) | 6 (4–14) | 280 (276–300) | 206.6 | 358.9 |
| curso | móvil | 100 (99–100) | 100 | 100 | 66 | 919 (916–922) | 0 | 31 (24–100) | 919 (916–922) | 151.3 | 303.7 |
| curso | escritorio | 100 | 100 | 100 | 66 | 300 (299–300) | 0 | 0 | 266 (266–267) | 151.3 | 303.7 |
| ayuda | móvil | 100 | 100 | 100 | 66 | 768 | 0 | 31 (29–31) | 768 | 148.8 | 293.9 |
| ayuda | escritorio | 100 | 100 | 100 | 66 | 218 (217–220) | 0 | 0 | 218 (217–220) | 148.8 | 293.9 |
| formulario | móvil | 100 | 100 | 100 | 66 | 772 (767–788) | 0 | 32 (22–32) | 772 (767–788) | 246.3 | 393.2 |
| formulario | escritorio | 100 | 100 | 100 | 66 | 222 (222–226) | 0 | 0 | 222 (222–226) | 246.3 | 395.8 |

Sin medir (no aplica en este build):
- biblioteca: sin recursos publicados la ruta responde 404 (ADR-0008).
- roadmap (R00): R00 en borrador: la landing responde 404 (DEV-11).
- 404: Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común.
