# Rendimiento de laboratorio (DEV-14)

Lighthouse sobre el build local. **Laboratorio, no campo**: INP y Core Web Vitals reales quedan NA hasta tener datos publicados.
Puntajes como guía interna, no conformidad. El SEO incluye el `noindex` intencional.

- **fecha:** 2026-12-15T20:18:27.527Z
- **commit:** 365a8db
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
| inicio | móvil | 100 | 100 | 100 | 66 | 757 (757–761) | 0 | 18 (11–21) | 757 (757–761) | 150.3 | 302 |
| inicio | escritorio | 100 | 100 | 100 | 66 | 207 (206–207) | 0 | 0 | 207 (206–207) | 150.3 | 302 |
| curso | móvil | 100 | 100 | 100 | 66 | 759 (757–760) | 0 | 20 (10–39) | 759 (757–760) | 151.9 | 303.4 |
| curso | escritorio | 100 | 100 | 100 | 66 | 207 (206–207) | 0 | 0 | 207 (206–207) | 151.9 | 303.4 |
| ayuda | móvil | 100 | 100 | 100 | 66 | 757 (755–758) | 0 | 10 (9–12) | 757 (755–758) | 150.3 | 295.8 |
| ayuda | escritorio | 100 | 100 | 100 | 66 | 206 (205–206) | 0 | 0 | 206 (205–206) | 150.3 | 295.8 |
| formulario | móvil | 100 | 100 | 100 | 66 | 762 (759–771) | 0 | 8 (8–14) | 762 (759–771) | 247.8 | 395.2 |
| formulario | escritorio | 100 | 100 | 100 | 66 | 208 (207–208) | 0 | 0 | 208 (207–208) | 247.8 | 397.8 |

Sin medir (no aplica en este build):
- biblioteca: sin recursos publicados la ruta responde 404 (ADR-0008).
- roadmap (R00): R00 en borrador: la landing responde 404 (DEV-11).
- 404: Lighthouse no audita páginas con estado 404; su peso es el de la plantilla común.
