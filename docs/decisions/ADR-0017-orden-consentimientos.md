# ADR-0017 — Orden real del historial de consentimientos

- **Fecha:** 2026-12-15 · **Estado:** implementada, en revisión · **Complementa:** ADR-0010 (modelo de datos) y ADR-0014 (novedades y baja)

## Contexto
La CI de `main` falló después del merge de DEV-14 (la misma rama había pasado como PR) en la prueba de base «carrera confirmación/baja» (DEV-12). El estado final era correcto, la baja, pero el historial de `consent_events`, ordenado por hora, mostraba la confirmación como último evento.

Causa: `occurred_at` tenía `default now()`, y en PostgreSQL `now()` es la hora de **inicio** de la transacción. Cuando la baja empieza antes que la confirmación y espera su bloqueo, escribe después pero con una hora anterior. El historial es la evidencia de consentimiento, así que tiene que reflejar el orden en que pasaron las cosas.

## Decisión
- Migración `0004_orden_consentimientos.sql`: `occurred_at` pasa a `default clock_timestamp()`, la hora en que se inserta la fila. Para un mismo contacto, las escrituras ya están serializadas por los bloqueos de intención y preferencia, así que esa hora sigue el orden real.
- No se reescriben filas existentes: no hay datos reales (captación apagada, ninguna base alojada).
- Prueba determinista nueva en `tests/db/marketing.test.ts`: la baja empieza su transacción, la confirmación termina en el medio y la baja escribe al final. Sin la migración falla; con ella pasa. La prueba de carrera original queda igual.

## Alcance que no cambia
Las otras columnas `now()` (`changed_at`, `confirmed_at`, `revoked_at`, etc.) no se usan para ordenar eventos entre transacciones concurrentes del mismo contacto, o la regla que las usa ya está cubierta por la revocación de enlaces dentro de la baja. Se revisan de nuevo si aparece un caso.

## Severidad
P2: no cambia ningún estado ni permiso, y no había datos reales. Afecta la trazabilidad del consentimiento, que es un requisito del gate Legal.
