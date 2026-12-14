# ADR-0004 — Remoto GitHub público y push automático

- **Fecha:** 2026-12-14 · **Aprobador:** propietario · **Estado:** aprobada, como excepción a S05_P01 V3 («GitHub privado propuesto»)

## Contexto
El propietario pidió subir el trabajo a `github.com/jonlifschitzpersonal-bit/jonylif-academy` y hacer commit y push automáticos en cada cambio. El repo es **público**. Se le advirtió y eligió dejarlo así.

## Decisión
- `origin` es ese repo. Cada cambio se commitea y se pushea (rama de trabajo y `main`).
- El credential helper es local al repo y usa la cuenta personal vía `gh auth token --user …`; la cuenta activa global de `gh` no se modifica.

## Salvaguardas por ser público
- Nunca versionar archivos del paquete privado: catálogo interno, recursos en borrador, ZIP, PDF, prototipos, QA ni métricas privadas. `.gitignore` refuerza esto, pero no es el control: el control es la revisión de `git ls-files` en cada ticket y la proyección fail-closed (DEV-03).
- Sin secretos ni datos personales en código, commits, issues ni logs de CI.
- El copy del curso que se incorpore en DEV-05 quedará visible en GitHub antes de aprobarse. **Riesgo aceptado por el propietario**; si se quiere evitar, se puede pasar el repo a privado sin cambiar nada del código.
- Un push no es un despliegue: la CI solo verifica.
