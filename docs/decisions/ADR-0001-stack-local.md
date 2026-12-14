# ADR-0001 — Stack de desarrollo local (D-S05-01)

- **Fecha:** 2026-12-14 · **Aprobador:** propietario (aprobó el plan de implementación) · **Estado:** aprobada para desarrollo local. No aprueba gastos, infraestructura ni publicación.

## Decisión
Next.js App Router, React, TypeScript strict, npm con lockfile, CSS variables + CSS propio + Tailwind, ESLint, Vitest y Zod. Monolito modular, Server Components por defecto. Sin ORM, CMS, librería de UI, auth, Docker ni Vercel.

## Versiones instaladas (verificadas con `npm view` el 2026-12-14)

| Paquete | Versión | Criterio |
|---|---|---|
| next / eslint-config-next | 16.5.1 | Último estable |
| react / react-dom | 19.3.1 | Compatible con Next 16 (`^19`) |
| typescript | 6.0.3 | **No 7.0.2**: `typescript-eslint` y `eslint-config-next` piden `<6.1.0` |
| eslint | 9.39.5 | **No 10.x**: `eslint-plugin-react` y `eslint-plugin-import` (dependencias de `eslint-config-next`) llegan como máximo a ESLint 9. npm marca la 9.39.5 como «no longer supported»; es una herramienta de desarrollo, no va al runtime. Reevaluar cuando `eslint-config-next` acepte ESLint 10. |
| tailwindcss / @tailwindcss/postcss | 4.3.5 | Último estable |
| vitest | 5.1.2 | Admite Node 24 |
| zod | 4.6.7 | Validación en fronteras |
| @types/node | 24.19.5 | Alineado con el runtime Node 24 |

Playwright se agrega cuando haga falta (DEV-04/DEV-14). `npm audit` al instalar: 0 vulnerabilidades.

## Alternativas
Astro y SPA + API (ver S05_P01 V3 §3). Next.js por SEO, por su evolución hacia futuras vistas de alumnos y por tener un único despliegue.

## Impacto
Los scripts de `scripts/` corren con el type stripping nativo de Node 24 (sin `tsx`); por eso `tsconfig` exige `erasableSyntaxOnly`.
