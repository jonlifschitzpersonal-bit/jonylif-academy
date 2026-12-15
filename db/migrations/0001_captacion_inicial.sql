-- 0001 — Modelo de captación (DEV-08). Ver ADR-0010.
-- Esquema propio no expuesto por la Data API de Supabase. Sin datos: solo estructura, roles y permisos.
-- Las migraciones son inmutables una vez aplicadas (el migrador compara checksums).

create schema academy;
comment on schema academy is 'Captación de jonylif academy: contactos, intenciones, verificación, consentimiento, entrega y envíos. Nunca expuesto a anon/authenticated.';

-- Rol de aplicación sin login: el rol con login de cada entorno se crea fuera de las migraciones (operación)
-- y hereda de este. Sin propiedad de objetos, sin DDL, sin BYPASSRLS.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'academy_app') then
    create role academy_app nologin noinherit nocreatedb nocreaterole;
  end if;
end $$;

revoke all on schema academy from public;
grant usage on schema academy to academy_app;

-- Defensa en profundidad para Supabase: si existen sus roles públicos, no tienen nada aquí.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema academy from %I', r);
      execute format('alter default privileges in schema academy revoke all on tables from %I', r);
      execute format('alter default privileges in schema academy revoke all on functions from %I', r);
    end if;
  end loop;
end $$;
alter default privileges in schema academy revoke all on tables from public;
alter default privileges in schema academy revoke all on functions from public;

-- ---------------------------------------------------------------------------------------------------------
-- Contactos. El email no es clave pública: id opaco. email_key deduplica (ver src/domain/contacts/email.ts).
create table academy.contacts (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (char_length(email) between 3 and 254),
  email_key   text not null unique check (email_key = lower(email_key) and char_length(email_key) between 3 and 254),
  name        text check (name is null or char_length(name) between 1 and 80),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Intenciones: una por contacto y propósito (MVP). Los propósitos son independientes entre sí.
create table academy.intents (
  id              uuid primary key default gen_random_uuid(),
  contact_id      uuid not null references academy.contacts (id) on delete cascade,
  purpose         text not null check (purpose in ('waitlist_course', 'roadmap_delivery', 'marketing')),
  status          text not null default 'accepted_pending'
                  check (status in ('accepted_pending', 'confirmed', 'expired', 'revoked')),
  notice_version  text not null check (char_length(notice_version) between 1 and 32),
  origin          text not null check (origin in ('web')),
  requested_at    timestamptz not null default now(),
  confirmed_at    timestamptz,
  unique (contact_id, purpose),
  unique (id, purpose),
  check ((status = 'confirmed') = (confirmed_at is not null))
);

-- Verificaciones: solo el hash del token (32 bytes). El propósito debe coincidir con el de la intención.
create table academy.verifications (
  id          uuid primary key default gen_random_uuid(),
  intent_id   uuid not null,
  purpose     text not null,
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  revoked_at  timestamptz,
  foreign key (intent_id, purpose) references academy.intents (id, purpose) on delete cascade,
  check (expires_at > created_at),
  check (used_at is null or revoked_at is null)
);
-- Como máximo una verificación vigente por intención: reemitir exige revocar la anterior en la misma transacción.
create unique index verifications_one_live_per_intent
  on academy.verifications (intent_id) where used_at is null and revoked_at is null;

-- Registro append-only de elecciones explícitas. Sin token crudo ni datos del formulario.
create table academy.consent_events (
  id              uuid primary key default gen_random_uuid(),
  contact_id      uuid not null references academy.contacts (id) on delete cascade,
  purpose         text not null check (purpose in ('waitlist_course', 'roadmap_delivery', 'marketing')),
  choice          text not null check (choice in ('requested', 'confirmed', 'withdrawn')),
  notice_version  text not null check (char_length(notice_version) between 1 and 32),
  method          text not null check (method in ('web_form', 'email_link', 'unsubscribe_link')),
  occurred_at     timestamptz not null default now()
);
create index consent_events_contact on academy.consent_events (contact_id, occurred_at);

create function academy.reject_update() returns trigger language plpgsql as $$
begin
  raise exception 'academy.%: registro append-only', tg_table_name using errcode = 'P0001';
end $$;
revoke all on function academy.reject_update() from public;
create trigger consent_events_append_only before update on academy.consent_events
  for each row execute function academy.reject_update();

-- Preferencia de marketing: separada de las demás finalidades; trazable a un evento de consentimiento.
create table academy.marketing_preferences (
  contact_id         uuid primary key references academy.contacts (id) on delete cascade,
  state              text not null default 'not_granted'
                     check (state in ('not_granted', 'pending', 'opted_in', 'opted_out')),
  notice_version     text check (notice_version is null or char_length(notice_version) between 1 and 32),
  evidence_event_id  uuid references academy.consent_events (id),
  changed_at         timestamptz not null default now(),
  check (state in ('not_granted') or evidence_event_id is not null)
);

-- Derecho de acceso a un recurso protegido (R00): solo para una intención roadmap_delivery confirmada.
create table academy.resource_access (
  id           uuid primary key default gen_random_uuid(),
  intent_id    uuid not null,
  purpose      text not null default 'roadmap_delivery' check (purpose = 'roadmap_delivery'),
  resource_id  text not null check (resource_id ~ '^R[0-9]{2}$'),
  version      text not null check (version ~ '^[0-9A-Za-z][0-9A-Za-z.-]{0,31}$'),
  granted_at   timestamptz not null default now(),
  revoked_at   timestamptz,
  foreign key (intent_id, purpose) references academy.intents (id, purpose) on delete cascade,
  unique (intent_id, resource_id, version)
);

create function academy.require_confirmed_intent() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from academy.intents where id = new.intent_id and status = 'confirmed') then
    raise exception 'academy.resource_access: la intención no está confirmada' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function academy.require_confirmed_intent() from public;
create trigger resource_access_requires_confirmed before insert on academy.resource_access
  for each row execute function academy.require_confirmed_intent();

-- Sesiones breves de acceso a la entrega: hash de credencial opaca, no identidad pública.
create table academy.access_sessions (
  id          uuid primary key default gen_random_uuid(),
  grant_id    uuid not null references academy.resource_access (id) on delete cascade,
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  check (expires_at > created_at)
);

-- Outbox de envíos: clave de envío estable por mensaje lógico, lease recuperable y error saneado.
create table academy.outbox (
  id                   uuid primary key default gen_random_uuid(),
  event_key            text not null unique check (char_length(event_key) between 8 and 128),
  kind                 text not null check (kind in ('verification_email', 'delivery_email', 'marketing_confirmation')),
  intent_id            uuid not null references academy.intents (id) on delete cascade,
  status               text not null default 'pending'
                       check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts             integer not null default 0 check (attempts between 0 and 50),
  next_attempt_at      timestamptz not null default now(),
  lease_until          timestamptz,
  provider_message_id  text check (provider_message_id is null or char_length(provider_message_id) <= 128),
  last_error           text check (last_error is null or char_length(last_error) <= 300),
  payload_encrypted    bytea,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (status <> 'processing' or lease_until is not null),
  -- En estado terminal no queda payload sensible.
  check (status not in ('sent', 'failed', 'cancelled') or payload_encrypted is null)
);
create index outbox_due on academy.outbox (next_attempt_at) where status in ('pending', 'processing');

-- Idempotencia de solicitudes: misma clave y mismo contenido = mismo efecto. Solo hashes; el resultado no lleva PII.
create table academy.request_idempotency (
  operation    text not null check (char_length(operation) between 1 and 64),
  key_hash     bytea not null check (octet_length(key_hash) = 32),
  fingerprint  bytea not null check (octet_length(fingerprint) = 32),
  result       jsonb,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  primary key (operation, key_hash),
  check (expires_at > created_at)
);

-- Límites de frecuencia persistentes: bucket opaco (hash) por finalidad/operación/origen y ventana.
create table academy.rate_limits (
  bucket        bytea not null check (octet_length(bucket) = 32),
  window_start  timestamptz not null,
  count         integer not null default 0 check (count >= 0),
  expires_at    timestamptz not null,
  primary key (bucket, window_start)
);

-- ---------------------------------------------------------------------------------------------------------
-- Permisos mínimos del rol de aplicación. Sin DELETE salvo en tablas de vida corta; sin cambiar emails.
grant select, insert on academy.contacts to academy_app;
grant update (name, updated_at) on academy.contacts to academy_app;
grant select, insert on academy.intents to academy_app;
grant update (status, confirmed_at) on academy.intents to academy_app;
grant select, insert on academy.verifications to academy_app;
grant update (used_at, revoked_at) on academy.verifications to academy_app;
grant select, insert on academy.consent_events to academy_app;
grant select, insert on academy.marketing_preferences to academy_app;
grant update (state, notice_version, evidence_event_id, changed_at) on academy.marketing_preferences to academy_app;
grant select, insert on academy.resource_access to academy_app;
grant update (revoked_at) on academy.resource_access to academy_app;
grant select, insert on academy.access_sessions to academy_app;
grant update (revoked_at) on academy.access_sessions to academy_app;
grant select, insert on academy.outbox to academy_app;
grant update (status, attempts, next_attempt_at, lease_until, provider_message_id, last_error, payload_encrypted, updated_at)
  on academy.outbox to academy_app;
grant select, insert, delete on academy.request_idempotency to academy_app;
grant update (result) on academy.request_idempotency to academy_app;
grant select, insert, delete on academy.rate_limits to academy_app;
grant update (count) on academy.rate_limits to academy_app;

-- RLS como defensa adicional: solo el rol de aplicación tiene política; cualquier otro rol sin bypass no ve filas.
do $$
declare t text;
begin
  foreach t in array array['contacts', 'intents', 'verifications', 'consent_events', 'marketing_preferences',
                           'resource_access', 'access_sessions', 'outbox', 'request_idempotency', 'rate_limits'] loop
    execute format('alter table academy.%I enable row level security', t);
    execute format('create policy app_all on academy.%I to academy_app using (true) with check (true)', t);
  end loop;
end $$;
