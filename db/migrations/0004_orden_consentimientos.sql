-- 0004 — Orden real del historial de consentimientos (corrige DEV-12). Ver ADR-0017.
-- Las migraciones son inmutables una vez aplicadas: el cambio va en una nueva.
--
-- occurred_at tomaba now(), que en PostgreSQL es la hora de INICIO de la transacción. Si una baja empieza antes
-- que una confirmación pero espera su bloqueo, la baja queda escrita con una hora anterior aunque ocurrió después:
-- el estado final es correcto (baja), pero el historial ordenado por hora la muestra antes que la confirmación.
-- clock_timestamp() es la hora del momento de la inserción, que en un mismo contacto ya está serializada por los
-- bloqueos de intención y preferencia. Solo afecta filas nuevas; no se reescribe historia existente.
alter table academy.consent_events alter column occurred_at set default clock_timestamp();
