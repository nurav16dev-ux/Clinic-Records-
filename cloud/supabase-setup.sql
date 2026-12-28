-- Clinic Records - cloud database setup (Supabase)
-- Run this once: Supabase -> SQL Editor -> New query -> paste everything -> Run.
-- It is safe to run again.
--
-- Who can see what (enforced by the database itself, not just hidden on screen):
--   admin  : everything (Dental, Vision, doctor shares, logins)
--   dental : dental records + shared settings
--   vision : vision records + shared settings
--   none   : nothing (a new login stays "none" until admin gives it a role)
-- Records are never deleted from the cloud: a removed record is only marked "deleted".

-- 1. Logins (one row per person, linked to Supabase Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique not null,
  role text not null default 'none' check (role in ('none', 'dental', 'vision', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. Records (one row per patient, OPD entry, treatment, test, expense, glasses order, ...)
create table if not exists public.records (
  key text primary key,
  side text not null check (side in ('dental', 'vision', 'admin', 'shared')),
  data jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
create index if not exists records_updated_at on public.records (updated_at);

-- 3. Daily history of every change (who changed what, and the old value)
create table if not exists public.record_history (
  id bigint generated always as identity primary key,
  key text not null,
  side text not null,
  old_data jsonb,
  new_data jsonb,
  deleted boolean not null default false,
  changed_at timestamptz not null default now(),
  changed_by uuid default auth.uid()
);

-- The role of the person who is logged in
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'none')
$$;

create or replace function public.can_use(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select case public.my_role()
    when 'admin' then true
    when 'dental' then s in ('dental', 'shared')
    when 'vision' then s in ('vision', 'shared')
    else false end
$$;

-- Server time and the person who saved, on every save; keep a history copy
create or replace function public.records_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  insert into public.record_history (key, side, old_data, new_data, deleted)
  values (new.key, new.side, case when tg_op = 'UPDATE' then old.data end, new.data, new.deleted);
  return new;
end $$;
drop trigger if exists records_stamp on public.records;
create trigger records_stamp before insert or update on public.records
  for each row execute function public.records_stamp();

-- A new login gets a profile. The very first login becomes admin; every later one waits for admin.
create or replace function public.new_login() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, role)
  values (
    new.id,
    lower(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))),
    case when exists (select 1 from public.profiles) then 'none' else 'admin' end
  );
  return new;
end $$;
drop trigger if exists on_new_login on auth.users;
create trigger on_new_login after insert on auth.users
  for each row execute function public.new_login();

-- Access rules
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.record_history enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() = 'admin');
drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles admin update" on public.profiles for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

drop policy if exists "records read" on public.records;
create policy "records read" on public.records for select to authenticated using (public.can_use(side));
drop policy if exists "records add" on public.records;
create policy "records add" on public.records for insert to authenticated with check (public.can_use(side));
drop policy if exists "records change" on public.records;
create policy "records change" on public.records for update to authenticated
  using (public.can_use(side)) with check (public.can_use(side));
-- No delete rule: nobody can delete rows through the app.

drop policy if exists "history admin read" on public.record_history;
create policy "history admin read" on public.record_history for select to authenticated
  using (public.my_role() = 'admin');

revoke all on public.profiles, public.records, public.record_history from anon;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.records to authenticated;
grant select on public.record_history to authenticated;

-- Is there an admin yet? (the app asks this before anyone logs in, to show "Create admin login")
create or replace function public.has_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where role = 'admin')
$$;
grant execute on function public.has_admin() to anon, authenticated;

-- Admin sets a new password for a staff login
create or replace function public.admin_set_password(target uuid, new_password text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if public.my_role() <> 'admin' then raise exception 'Only admin can do this.'; end if;
  if length(coalesce(new_password, '')) < 6 then raise exception 'Use at least 6 letters or numbers.'; end if;
  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')), updated_at = now()
  where id = target;
end $$;
revoke execute on function public.admin_set_password(uuid, text) from public, anon;
grant execute on function public.admin_set_password(uuid, text) to authenticated;

-- Space used (admin Backup page)
create or replace function public.space_used() returns bigint
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() <> 'admin' then return null; end if;
  return pg_database_size(current_database());
end $$;
revoke execute on function public.space_used() from public, anon;
grant execute on function public.space_used() to authenticated;

-- Live updates between PCs
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when others then null; end $$;
