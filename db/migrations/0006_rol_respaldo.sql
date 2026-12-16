-- 0006 — Rol de copias de seguridad (DEV-16). Ver ADR-0021.
-- Solo lectura de las tablas con datos que hay que poder recuperar. Las tablas de vida corta (límites de
-- frecuencia e idempotencia) no se copian: se regeneran solas y no tienen nada que recuperar.
-- El rol con login de cada entorno se crea fuera de las migraciones (operación) y hereda de este.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'academy_backup') then
    create role academy_backup nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;

grant usage on schema academy to academy_backup;
-- Versión del esquema, para restaurar sobre las mismas migraciones. El esquema lo crea el migrador.
grant usage on schema academy_migrations to academy_backup;
grant select on academy_migrations.applied to academy_backup;

do $$
declare t text;
begin
  foreach t in array array['contacts', 'intents', 'verifications', 'consent_events', 'marketing_preferences',
                           'resource_access', 'access_sessions', 'outbox', 'unsubscribe_credentials',
                           'analytics_events', 'analytics_daily', 'intent_attribution'] loop
    execute format('grant select on academy.%I to academy_backup', t);
    -- RLS sigue activa: el rol solo tiene una política de lectura, nunca de escritura.
    execute format('create policy backup_read on academy.%I for select to academy_backup using (true)', t);
  end loop;
end $$;
