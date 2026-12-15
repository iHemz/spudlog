-- Saving a running tally from the device, and running it.
--
-- save_tally works like upsert_daily_report (ADR-005): idempotent on replay,
-- and an older device edit never overwrites a newer one. The lines are
-- replaced as a set, in the order given. A run tally is locked: reopen it to
-- change it. All three run as the caller (security invoker), so RLS applies.
--
--   tally  {id, well_id, section_id, string_name, target_shoe_ft,
--           target_hanger_ft, rkb_elevation_ft, client_updated_at}
--   lines  [{id, item_id, joint_no, measured_length_ft, kind, note}]
create function public.save_tally(tally jsonb, lines jsonb)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  company uuid := public.current_company_id();
  tid uuid := (tally ->> 'id')::uuid;
  incoming timestamptz := (tally ->> 'client_updated_at')::timestamptz;
  existing public.tallies;
begin
  if company is null or not public.can_write_tubulars() then
    raise exception 'not allowed to write tallies';
  end if;

  select * into existing from public.tallies t where t.id = tid;
  if existing.id is not null and existing.client_updated_at >= incoming then
    return 'stale';  -- the server already holds this edit or a newer one
  end if;
  if existing.status = 'run' then
    raise exception 'This tally has been run: reopen it to change it.';
  end if;
  if existing.id is not null and existing.well_id <> (tally ->> 'well_id')::uuid then
    raise exception 'A tally can''t move to another well.';
  end if;

  insert into public.tallies (
    id, company_id, well_id, section_id, string_name, target_shoe_ft,
    target_hanger_ft, rkb_elevation_ft, client_updated_at, created_by)
  values (
    tid, company, (tally ->> 'well_id')::uuid, (tally ->> 'section_id')::uuid,
    tally ->> 'string_name', (tally ->> 'target_shoe_ft')::numeric,
    (tally ->> 'target_hanger_ft')::numeric, (tally ->> 'rkb_elevation_ft')::numeric,
    incoming, auth.uid())
  on conflict (id) do update set
    section_id = excluded.section_id,
    string_name = excluded.string_name,
    target_shoe_ft = excluded.target_shoe_ft,
    target_hanger_ft = excluded.target_hanger_ft,
    rkb_elevation_ft = excluded.rkb_elevation_ft,
    client_updated_at = excluded.client_updated_at;

  delete from public.tally_lines l where l.tally_id = tid;
  insert into public.tally_lines (
    id, company_id, tally_id, position, item_id, joint_no, measured_length_ft, kind, note)
  select (l.value ->> 'id')::uuid, company, tid, l.ordinality::integer,
         (l.value ->> 'item_id')::uuid, coalesce(trim(l.value ->> 'joint_no'), ''),
         (l.value ->> 'measured_length_ft')::numeric, l.value ->> 'kind',
         coalesce(l.value ->> 'note', '')
  from jsonb_array_elements(coalesce(lines, '[]'::jsonb)) with ordinality as l(value, ordinality);

  return case when existing.id is null then 'created' else 'updated' end;
end $$;
revoke execute on function public.save_tally(jsonb, jsonb) from public, anon;
grant execute on function public.save_tally(jsonb, jsonb) to authenticated;

-- Marks a tally as run on a date: one 'run' movement per item takes its
-- pieces off the well's stock. The well's location is made if it has none.
create function public.run_tally(tally_id uuid, run_on date)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  company uuid := public.current_company_id();
  t public.tallies;
  well_name text;
  loc uuid;
begin
  if company is null or not public.can_write_tubulars() then
    raise exception 'not allowed to write tallies';
  end if;
  select * into t from public.tallies x where x.id = run_tally.tally_id for update;
  if t.id is null then
    raise exception 'This tally no longer exists.';
  elsif t.status = 'run' then
    raise exception 'This tally is already marked as run.';
  elsif not exists (select 1 from public.tally_lines l where l.tally_id = t.id) then
    raise exception 'The tally has no lines.';
  elsif exists (select 1 from public.tally_lines l
                where l.tally_id = t.id and l.item_id is null and l.kind in ('joint', 'pup')) then
    raise exception 'Choose the item for every joint and pup first.';
  end if;

  select l.id into loc from public.locations l where l.well_id = t.well_id;
  if loc is null then
    select w.name into well_name from public.wells w where w.id = t.well_id;
    if exists (select 1 from public.locations l
               where l.company_id = company and lower(trim(l.name)) = lower(trim(well_name))) then
      well_name := well_name || ' (well)';
    end if;
    insert into public.locations (company_id, name, kind, well_id)
    values (company, well_name, 'well', t.well_id) returning id into loc;
  end if;

  insert into public.movements (
    company_id, item_id, from_location_id, kind, joints, length_ft, moved_on,
    reference, tally_id, created_by)
  select company, l.item_id, loc, 'run', count(*)::integer, sum(l.measured_length_ft),
         run_tally.run_on, t.string_name, t.id, auth.uid()
  from public.tally_lines l
  where l.tally_id = t.id and l.item_id is not null
  group by l.item_id;

  update public.tallies x set status = 'run', run_on = run_tally.run_on, client_updated_at = now()
  where x.id = t.id;
end $$;
revoke execute on function public.run_tally(uuid, date) from public, anon;
grant execute on function public.run_tally(uuid, date) to authenticated;

-- Undoes run_tally: the pipe goes back on the well's stock and the tally can
-- be edited again. Device copies older than this are then stale.
create function public.reopen_tally(tally_id uuid)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if public.current_company_id() is null or not public.can_write_tubulars() then
    raise exception 'not allowed to write tallies';
  end if;
  delete from public.movements m where m.tally_id = reopen_tally.tally_id and m.kind = 'run';
  update public.tallies x set status = 'draft', run_on = null, client_updated_at = now()
  where x.id = reopen_tally.tally_id;
end $$;
revoke execute on function public.reopen_tally(uuid) from public, anon;
grant execute on function public.reopen_tally(uuid) to authenticated;
