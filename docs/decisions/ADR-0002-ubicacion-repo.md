# ADR-0002 — Ubicación y nombre del repositorio

- **Fecha:** 2026-12-14 · **Aprobador:** propietario · **Estado:** aprobada

## Contexto
S05_P01 V3 §6 proponía llamar al repo `jonylif-academy/`, el mismo nombre que ya tiene el paquete privado de referencias (`D:\Escritorio\jonylif-academy`). CLAUDE.md prohíbe iniciar git en el paquete o copiarlo al repo.

## Decisión
Repo local en `D:\Escritorio\jonylif-academy-app`. El paquete queda como referencia de solo lectura en `../jonylif-academy/`. Nada del paquete (ZIP, PDF, catálogo interno, prototipos, QA) entra al repo.

## Impacto
Las rutas a referencias en CLAUDE.md y en los scripts son relativas a `../jonylif-academy/`. Si el paquete se mueve, se actualizan esas rutas; el código no depende de ellas en build ni en CI.
