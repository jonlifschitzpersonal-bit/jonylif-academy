# Rendimiento de laboratorio (DEV-14)

Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.
Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.

- **fecha:** 2026-12-18T19:50:54.106Z
- **commit:** f653171, más el grano incluido en el CSS (commit siguiente)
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
| inicio | móvil | 100 | 100 | 100 | 66 | 1900 (1900–1910) | 0 | 60 (33–63) | 934 (933–935) | 152.4 | 311.4 |
| inicio | escritorio | 100 | 100 | 100 | 66 | 265 (263–266) | 0 | 0 | 265 (263–266) | 152.4 | 314 |
| curso | móvil | 100 | 100 | 100 | 66 | 776 (773–776) | 0 | 52 (46–75) | 776 (773–776) | 150.5 | 307.5 |
| curso | escritorio | 100 | 100 | 100 | 66 | 223 (220–227) | 0 | 0 | 223 (220–227) | 150.5 | 323.8 |
| ayuda | móvil | 100 | 100 | 100 | 66 | 769 (768–773) | 0 | 22 (19–30) | 769 (768–773) | 148.9 | 306.6 |
| ayuda | escritorio | 100 | 100 | 100 | 66 | 219 (218–220) | 0 | 0 | 219 (218–220) | 148.9 | 309.2 |
| formulario | móvil | 100 | 100 | 100 | 66 | 772 (771–787) | 0 | 34 (33–34) | 772 (771–787) | 246.5 | 400.6 |
| formulario | escritorio | 100 | 100 | 100 | 66 | 219 (218–219) | 0 | 0 | 219 (218–219) | 246.5 | 411.2 |

Sin medir (no aplica en este build):
- biblioteca: sin recursos publicados la ruta responde 404 (ADR-0008).
- roadmap (R00): R00 en borrador: la landing responde 404 (DEV-11).
- 404: Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común.
