-- 0003 — Analítica propia mínima (DEV-13). Ver ADR-0015 y docs/analytics/.
-- Sin datos: solo estructura y permisos. Las migraciones son inmutables una vez aplicadas.
--
-- Separación de finalidades:
-- - analytics_events: eventos sueltos SIN identificadores de persona, contacto, intención ni navegación.
-- - analytics_daily: totales por día local sin identificadores; lo que queda después de la retención de eventos.
-- - intent_attribution: campaña saneada de una solicitud (dato del CRM, ligado a la intención). Solo se escribe
--   con la analítica encendida y se borra con el contacto. Nunca se copia el id de intención a la analítica.

-- ---------------------------------------------------------------------------------------------------------
-- Roles nuevos, sin login (el rol con login de cada entorno se crea fuera de las migraciones y hereda):
-- - academy_reporting: lee eventos y totales, y el estado de la cola de correos, para el reporte y el estado
--   operativo. No escribe nada ni ve datos de personas.
-- - academy_retention: mueve eventos vencidos a totales diarios y borra lo vencido. Nada más.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'academy_reporting') then
    create role academy_reporting nologin noinherit nocreatedb nocreaterole;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'academy_retention') then
    create role academy_retention nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;
grant usage on schema academy to academy_reporting, academy_retention;

-- Valores de campaña: solo minúsculas, dígitos y guion bajo (la app ya filtra contra la lista cerrada).
create domain academy.campaign_value as text check (value ~ '^[a-z0-9_]{1,64}$');

create table academy.analytics_events (
  event_id          uuid primary key default gen_random_uuid(),
  schema_version    smallint not null check (schema_version between 1 and 100),
  event_name        text not null check (event_name in (
                      'home_view', 'course_view', 'resource_list_view', 'resource_view', 'resource_download_click',
                      'waitlist_form_view', 'waitlist_signup_requested', 'waitlist_signup_confirmed',
                      'roadmap_view', 'roadmap_request', 'roadmap_email_confirmed', 'roadmap_download_click',
                      'roadmap_guide_open', 'marketing_opt_in')),
  emitter           text not null check (emitter in ('client', 'server')),
  -- Hora del servidor (para eventos del navegador, la de recepción).
  occurred_at       timestamptz not null default now(),
  -- Lo fija el servidor desde APP_ENV; el navegador no puede marcar un evento como de producción.
  environment       text not null check (environment in ('local', 'ci', 'staging', 'production')),
  page_key          text check (page_key in ('home', 'course', 'waitlist_form', 'resource_list', 'resource_detail',
                                             'roadmap', 'roadmap_delivery')),
  purpose           text check (purpose in ('waitlist_course', 'roadmap_delivery', 'marketing')),
  resource_id       text check (resource_id ~ '^R[0-9]{2}$'),
  resource_version  text check (resource_version ~ '^[0-9A-Za-z][0-9A-Za-z.-]{0,31}$'),
  -- Solo en confirmaciones: día local de la solicitud, para cohortes. No identifica a nadie.
  cohort_date       date,
  utm_source        academy.campaign_value,
  utm_medium        academy.campaign_value,
  utm_campaign      academy.campaign_value,
  utm_content       academy.campaign_value,
  utm_term          academy.campaign_value,
  check ((utm_source is null) = (utm_medium is null) and (utm_source is null) = (utm_campaign is null)),
  check (utm_source is not null or (utm_content is null and utm_term is null)),
  check ((resource_id is null) = (resource_version is null))
);
create index analytics_events_time on academy.analytics_events (occurred_at);

create table academy.analytics_daily (
  id                bigint generated always as identity primary key,
  day               date not null,
  environment       text not null check (environment in ('local', 'ci', 'staging', 'production')),
  schema_version    smallint not null,
  event_name        text not null,
  emitter           text not null check (emitter in ('client', 'server')),
  page_key          text,
  purpose           text,
  resource_id       text,
  resource_version  text,
  cohort_date       date,
  utm_source        academy.campaign_value,
  utm_medium        academy.campaign_value,
  utm_campaign      academy.campaign_value,
  utm_content       academy.campaign_value,
  utm_term          academy.campaign_value,
  events            integer not null check (events > 0),
  rolled_up_at      timestamptz not null default now()
);
create index analytics_daily_day on academy.analytics_daily (day);

create table academy.intent_attribution (
  intent_id     uuid primary key references academy.intents (id) on delete cascade,
  utm_source    academy.campaign_value not null,
  utm_medium    academy.campaign_value not null,
  utm_campaign  academy.campaign_value not null,
  utm_content   academy.campaign_value,
  utm_term      academy.campaign_value,
  created_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------------------
-- Permisos mínimos.
-- La aplicación solo AGREGA eventos: no los lee, no los cambia ni los borra.
grant insert on academy.analytics_events to academy_app;
grant select, insert on academy.intent_attribution to academy_app;

grant select on academy.analytics_events, academy.analytics_daily to academy_reporting;
-- Estado de la cola de correos, sin payload, destino ni errores con texto.
grant select (id, kind, status, attempts, next_attempt_at, lease_until, created_at, updated_at) on academy.outbox to academy_reporting;

grant select, delete on academy.analytics_events to academy_retention;
grant select, insert, delete on academy.analytics_daily to academy_retention;

alter table academy.analytics_events enable row level security;
alter table academy.analytics_daily enable row level security;
alter table academy.intent_attribution enable row level security;
create policy app_insert on academy.analytics_events for insert to academy_app with check (true);
create policy reporting_read on academy.analytics_events for select to academy_reporting using (true);
create policy retention_read on academy.analytics_events for select to academy_retention using (true);
create policy retention_delete on academy.analytics_events for delete to academy_retention using (true);
create policy reporting_read on academy.analytics_daily for select to academy_reporting using (true);
create policy retention_all on academy.analytics_daily to academy_retention using (true) with check (true);
create policy app_all on academy.intent_attribution to academy_app using (true) with check (true);
create policy reporting_read on academy.outbox for select to academy_reporting using (true);

-- Defensa en profundidad para Supabase (como en 0001/0002).
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on academy.analytics_events, academy.analytics_daily, academy.intent_attribution from %I', r);
      execute format('revoke all on domain academy.campaign_value from %I', r);
    end if;
  end loop;
end $$;
revoke all on academy.analytics_events, academy.analytics_daily, academy.intent_attribution from public;
