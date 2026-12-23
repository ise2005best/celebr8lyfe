-- T-02 (agreed 17 Dec): a guest at a table may join with a name only; the phone number is optional.
-- A phone number, when given, is still unique and still finds the returning guest. A guest without one is a new guest
-- each time they join; their session cookie keeps them on their tab, as it does for every guest.

alter table public.guests alter column phone drop not null;

create or replace function public.upsert_guest(p_phone text, p_name text) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  if p_phone is null then
    insert into public.guests (phone, name) values (null, trim(p_name)) returning id into v_id;
    return v_id;
  end if;
  insert into public.guests (phone, name) values (p_phone, trim(p_name))
  on conflict (phone) do update set name = excluded.name, updated_at = now()
  returning id into v_id;
  return v_id;
end
$$;
