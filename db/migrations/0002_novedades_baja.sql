-- 0002 — Novedades: confirmación propia y baja (DEV-12). Ver ADR-0014.
-- Sin datos: solo estructura y permisos. Las migraciones son inmutables una vez aplicadas.

-- Credenciales de baja de novedades: opacas, solo el hash, ligadas a un contacto y a la finalidad marketing.
-- Reutilizables (la baja es idempotente) y con vencimiento. Cada correo de novedades lleva la suya.
create table academy.unsubscribe_credentials (
  id          uuid primary key default gen_random_uuid(),
  contact_id  uuid not null references academy.contacts (id) on delete cascade,
  purpose     text not null default 'marketing' check (purpose = 'marketing'),
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  check (expires_at > created_at)
);
create index unsubscribe_credentials_contact on academy.unsubscribe_credentials (contact_id);

-- Las verificaciones de novedades solo se emiten para la intención de propósito marketing; el resto de las
-- tablas ya admite ese propósito (ADR-0010). La baja revoca la intención: estado 'revoked' sin confirmed_at.

grant select, insert on academy.unsubscribe_credentials to academy_app;

alter table academy.unsubscribe_credentials enable row level security;
create policy app_all on academy.unsubscribe_credentials to academy_app using (true) with check (true);

-- Defensa en profundidad para Supabase (como en 0001).
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on academy.unsubscribe_credentials from %I', r);
    end if;
  end loop;
end $$;
revoke all on academy.unsubscribe_credentials from public;
