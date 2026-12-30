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
  owner uuid not null default auth.uid() references auth.users,
  history jsonb not null default '[]'
);
alter table quotes enable row level security;
create policy own_quotes on quotes for all to authenticated
  using (public.is_staff() and owner = auth.uid()) with check (public.is_staff() and owner = auth.uid());
revoke all on quotes from anon, authenticated;
grant select, delete on quotes to authenticated;
grant insert (date, valid_until, data) on quotes to authenticated;
grant update (status, date, valid_until, data) on quotes to authenticated;

-- Every edit keeps the previous version; the app cannot write history itself.
create function keep_history() returns trigger language plpgsql as $$
begin
  new.history := old.history;
  if new.data is distinct from old.data or new.date is distinct from old.date then
    new.history := old.history || jsonb_build_array(jsonb_build_object('date', old.date, 'valid_until', old.valid_until, 'data', old.data));
  end if;
  return new;
end $$;
create trigger quotes_history before update on quotes for each row execute function keep_history();

-- After creating a user (Authentication > Users), allow them:
-- insert into staff select id from auth.users where email = 'you@example.com';

-- Bills (invoices). Existing project: run only this part once in the SQL editor.
create table bills (
  id bigint generated always as identity (start with 5099) primary key,
  date date not null,
  data jsonb not null check (jsonb_typeof(data->'items') = 'array' and pg_column_size(data) < 100000),
  created_at timestamptz not null default now(),
  owner uuid not null default auth.uid() references auth.users
);
alter table bills enable row level security;
create policy own_bills on bills for all to authenticated
  using (public.is_staff() and owner = auth.uid()) with check (public.is_staff() and owner = auth.uid());
revoke all on bills from anon, authenticated;
grant select, delete on bills to authenticated;
grant insert (date, data) on bills to authenticated;
grant update (date, data) on bills to authenticated;
