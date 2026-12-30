-- Allows moving an order one step back as well as forward.
create or replace function check_status() returns trigger language plpgsql as $$
declare f text[] := array['quoted','confirmed','production','ready','dispatched','delivered'];
begin
  if abs(array_position(f, new.status) - array_position(f, old.status)) <> 1 then raise exception 'Invalid status change'; end if;
  return new;
end $$;
