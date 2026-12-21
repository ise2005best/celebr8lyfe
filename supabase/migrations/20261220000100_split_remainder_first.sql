-- Equal split in kobo (agreed 20 Dec): every payer pays the floor share, and Bill 1, the guest who asked to split,
-- also takes the leftover kobo. Replaces the earlier rule (remainder to the last payer). Matches splitEqually in
-- lib/money.ts.
create or replace function public.split_amounts(p_balance bigint, p_count integer) returns bigint[]
language plpgsql immutable set search_path = '' as $$
declare
  v_share bigint;
  v_result bigint[];
begin
  if p_count is null or p_count < 1 then
    raise exception 'bad_split_count';
  end if;
  v_share := p_balance / p_count;
  v_result := array[p_balance - v_share * (p_count - 1)];
  for i in 2 .. p_count loop
    v_result := v_result || v_share;
  end loop;
  return v_result;
end
$$;
