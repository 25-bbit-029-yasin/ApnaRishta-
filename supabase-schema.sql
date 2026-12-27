-- ============================================================================
-- Apna Rishta - Supabase schema.  Safe to run more than once.
-- Supabase Dashboard -> SQL Editor -> New query -> paste all -> Run
-- ============================================================================

create table if not exists public.profiles (
  id text primary key,
  status text not null default 'approved',
  is_demo boolean not null default false,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- email and mobile are private: only the member and the server can read them
create table if not exists public.member_private (
  id text primary key references public.profiles (id) on delete cascade,
  email text,
  mobile text
);

-- moves contacts out of the public table if an older version of this file was used
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profiles' and column_name = 'email') then
    insert into public.member_private (id, email, mobile)
      select id, email, mobile from public.profiles on conflict (id) do nothing;
    alter table public.profiles drop column email, drop column mobile;
    update public.profiles set data = data - 'email' - 'mobile' - 'password';
  end if;
end $$;

create table if not exists public.admin_settings (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.custom_pages  (id text primary key, data jsonb not null default '{}'::jsonb);

alter table public.profiles       enable row level security;
alter table public.member_private enable row level security;
alter table public.admin_settings enable row level security;  -- no policies: server only
alter table public.custom_pages   enable row level security;

-- remove policies from any earlier version
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('profiles','member_private','admin_settings','custom_pages')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

create policy "approved profiles and own profile" on public.profiles for select
  using (status = 'approved' or auth.uid()::text = id);
create policy "insert own profile" on public.profiles for insert
  with check (auth.uid()::text = id);
create policy "update own profile" on public.profiles for update
  using (auth.uid()::text = id) with check (auth.uid()::text = id);

create policy "own contact details" on public.member_private for all
  using (auth.uid()::text = id) with check (auth.uid()::text = id);

create policy "pages are public to read" on public.custom_pages for select using (true);

-- a member cannot unblock or feature themselves
create or replace function public.protect_profile_fields() returns trigger language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.status := 'approved';
      new.is_demo := false;
      new.data := new.data - 'isFeatured';
    else
      new.status := old.status;
      new.is_demo := old.is_demo;
      new.data := (new.data - 'isFeatured') ||
        case when old.data ? 'isFeatured' then jsonb_build_object('isFeatured', old.data -> 'isFeatured') else '{}'::jsonb end;
<<<<<<< HEAD
      -- a finished rishta can only be reopened by the admin
      if old.data ->> 'rishtaDone' = 'true' then
        new.data := new.data || jsonb_build_object('rishtaDone', true, 'doneAt', old.data -> 'doneAt');
      end if;
=======
>>>>>>> 2f2f06cabea634320ea27d958c56dc11c525c749
    end if;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields before insert or update on public.profiles
  for each row execute function public.protect_profile_fields();

grant select on public.profiles, public.custom_pages to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select, insert, update on public.member_private to authenticated;
grant all on public.profiles, public.member_private, public.admin_settings, public.custom_pages to service_role;
