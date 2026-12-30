-- Only users listed in staff can read or write. Run once on a new project.
create table staff (user_id uuid primary key references auth.users on delete cascade);
alter table staff enable row level security;
revoke all on staff from anon, authenticated;
create function is_staff() returns boolean language sql stable security definer set search_path = ''
  as $$ select exists (select 1 from public.staff where user_id = auth.uid()) $$;

create table quotes (
  id bigint generated always as identity (start with 1010) primary key,
  date date not null,
  valid_until date not null,
  data jsonb not null check (jsonb_typeof(data->'items') = 'array' and pg_column_size(data) < 100000),
  status text not null default 'quoted' check (status in ('quoted','confirmed','production','ready','dispatched','delivered')),
  created_at timestamptz not null default now(),
  owner uuid not null default auth.uid() references auth.users
);
alter table quotes enable row level security;
create policy own_quotes on quotes for all to authenticated
  using (public.is_staff() and owner = auth.uid()) with check (public.is_staff() and owner = auth.uid());
revoke all on quotes from anon, authenticated;
grant select, delete on quotes to authenticated;
grant insert (date, valid_until, data) on quotes to authenticated;
grant update (status) on quotes to authenticated;

-- After creating a user (Authentication > Users), allow them:
-- insert into staff select id from auth.users where email = 'you@example.com';
