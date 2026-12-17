# Rendimiento de laboratorio (DEV-14)

Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.
Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.

- **fecha:** 2026-12-17T15:51:18.741Z
- **commit:** c6894b8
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
| inicio | móvil | 98 (95–99) | 100 | 100 | 66 | 927 (925–933) | 0 | 164 (93–245) | 927 (925–933) | 158.7 | 309.9 |
| inicio | escritorio | 100 | 100 | 100 | 66 | 270 (266–304) | 0 (0–0.002) | 0 | 270 (266–304) | 158.7 | 309.9 |
| curso | móvil | 99 (99–100) | 100 | 100 | 66 | 923 (920–923) | 0 | 102 (31–106) | 923 (920–923) | 151.3 | 301.7 |
| curso | escritorio | 100 | 100 | 100 | 66 | 299 (296–299) | 0 | 0 | 268 (265–270) | 151.3 | 301.7 |
| ayuda | móvil | 100 | 100 | 100 | 66 | 768 (768–769) | 0 | 30 (23–39) | 768 (768–769) | 148.8 | 291.9 |
| ayuda | escritorio | 100 | 100 | 100 | 66 | 218 (218–219) | 0 | 0 | 218 (218–219) | 148.8 | 291.9 |
| formulario | móvil | 100 | 100 | 100 | 66 | 772 (770–781) | 0 | 31 (30–31) | 772 (770–781) | 246.3 | 391.3 |
| formulario | escritorio | 100 | 100 | 100 | 66 | 219 (219–222) | 0 | 0 | 219 (219–222) | 246.3 | 393.9 |

Sin medir (no aplica en este build):
- biblioteca: sin recursos publicados la ruta responde 404 (ADR-0008).
- roadmap (R00): R00 en borrador: la landing responde 404 (DEV-11).
- 404: Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común.
