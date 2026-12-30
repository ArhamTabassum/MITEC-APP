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
  created_at timestamptz not null default now()
);
alter table quotes enable row level security;
create policy staff_only on quotes for all to authenticated using (public.is_staff()) with check (public.is_staff());
revoke all on quotes from anon, authenticated;
grant select on quotes to authenticated;
grant insert (date, valid_until, data) on quotes to authenticated;
grant update (status) on quotes to authenticated;

-- Status can move one step forward or back.
create function check_status() returns trigger language plpgsql as $$
declare f text[] := array['quoted','confirmed','production','ready','dispatched','delivered'];
begin
  if abs(array_position(f, new.status) - array_position(f, old.status)) <> 1 then raise exception 'Invalid status change'; end if;
  return new;
end $$;
create trigger quotes_status before update on quotes for each row execute function check_status();

-- After creating a user (Authentication > Users), allow them:
-- insert into staff select id from auth.users where email = 'you@example.com';
