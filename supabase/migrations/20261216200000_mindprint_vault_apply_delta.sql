-- Apply a record-level vault delta inside Postgres so the app server never
-- loads, compares and re-uploads the whole multi-megabyte vault on each save.
-- Same rules as applyVaultDelta (src/lib/mindprint/vault-delta.ts): every touched
-- record must still equal its "before" (or already equal its "value"), otherwise
-- nothing is written and the caller gets a conflict.
create or replace function public.mindprint_apply_vault_delta(p_id text, p_delta jsonb, p_max bigint)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  cur_state jsonb; cur_version timestamptz; st jsonb; f jsonb; l jsonb; e jsonb;
  k text; rid text; remote jsonb; m jsonb; ids text[]; n_ids int; arr jsonb; v timestamptz;
begin
  select state, updated_at into cur_state, cur_version from mindprint_vault where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'missing'); end if;
  st := cur_state;
  for f in select value from jsonb_array_elements(coalesce(p_delta->'fields', '[]')) loop
    k := f->>'key'; remote := st->k;
    if not ((case when f ? 'before' then remote is not null and remote = f->'before' else remote is null end)
         or (case when f ? 'value' then remote is not null and remote = f->'value' else remote is null end)) then
      return jsonb_build_object('ok', false, 'reason', 'conflict');
    end if;
    if f ? 'value' then st := st || jsonb_build_object(k, f->'value'); else st := st - k; end if;
  end loop;
  for l in select value from jsonb_array_elements(coalesce(p_delta->'lists', '[]')) loop
    k := l->>'key'; arr := st->k;
    if arr is null or jsonb_typeof(arr) <> 'array' then return jsonb_build_object('ok', false, 'reason', 'conflict'); end if;
    if exists (select 1 from jsonb_array_elements(arr) x where jsonb_typeof(x) <> 'object' or jsonb_typeof(x->'id') is distinct from 'string' or length(x->>'id') not between 1 and 512) then
      return jsonb_build_object('ok', false, 'reason', 'conflict');
    end if;
    select coalesce(jsonb_object_agg(x->>'id', x), '{}'), coalesce(array_agg(x->>'id' order by o), '{}'), count(*)
      into m, ids, n_ids from jsonb_array_elements(arr) with ordinality t(x, o);
    if (select count(distinct i) from unnest(ids) i) <> n_ids then return jsonb_build_object('ok', false, 'reason', 'conflict'); end if;
    for e in select value from jsonb_array_elements(coalesce(l->'edits', '[]')) loop
      rid := e->>'id'; remote := m->rid;
      if not ((case when e ? 'before' then remote is not null and remote = e->'before' else remote is null end)
           or (case when e ? 'value' then remote is not null and remote = e->'value' else remote is null end)) then
        return jsonb_build_object('ok', false, 'reason', 'conflict');
      end if;
      if e ? 'value' then
        if jsonb_typeof(e->'value') <> 'object' then return jsonb_build_object('ok', false, 'reason', 'conflict'); end if;
        if not (m ? rid) then ids := ids || rid; end if;
        m := m || jsonb_build_object(rid, e->'value');
      else
        m := m - rid;
      end if;
    end loop;
    select coalesce(jsonb_agg(m->u.i order by u.o), '[]') into arr from (
      select i, min(o) o from (
        select i, o from jsonb_array_elements_text(coalesce(l->'order', '[]')) with ordinality a(i, o)
        union all select i, o + 1000000000 from unnest(ids) with ordinality b(i, o)
      ) z group by i
    ) u where m ? u.i;
    st := st || jsonb_build_object(k, arr);
  end loop;
  if st = cur_state then return jsonb_build_object('ok', true, 'version', cur_version); end if;
  if octet_length(st::text) > p_max then return jsonb_build_object('ok', false, 'reason', 'size'); end if;
  v := greatest(date_trunc('milliseconds', clock_timestamp()), cur_version + interval '1 millisecond');
  update mindprint_vault set state = st, updated_at = v where id = p_id;
  return jsonb_build_object('ok', true, 'version', v);
end;
$$;
revoke all on function public.mindprint_apply_vault_delta(text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.mindprint_apply_vault_delta(text, jsonb, bigint) to service_role;

-- Read the vault as text so the app server forwards it without parsing it.
create or replace function public.mindprint_vault_text(p_id text)
returns table(state text, updated_at timestamptz)
language sql stable security invoker set search_path = public
as $$ select v.state::text, v.updated_at from mindprint_vault v where v.id = p_id $$;
revoke all on function public.mindprint_vault_text(text) from public, anon, authenticated;
grant execute on function public.mindprint_vault_text(text) to service_role;
