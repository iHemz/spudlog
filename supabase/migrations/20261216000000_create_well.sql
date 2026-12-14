-- Creates a well with its hole sections and planned curve in one transaction,
-- so a dropped connection never leaves a well without its plan. Runs as the
-- caller (security invoker): RLS and the writer check still apply.
--
--   well      {name, field, rig, spud_date, planned_td_ft, status}
--   sections  [{size_in, planned_start_ft, planned_end_ft, casing_size_in, planned_days}]
--   plan      [{day, planned_depth_ft}]

create function public.create_well(well jsonb, sections jsonb, plan jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  company uuid := public.current_company_id();
  new_id uuid;
begin
  if company is null or not public.can_write() then
    raise exception 'not allowed to create wells';
  end if;

  insert into public.wells (company_id, name, field, rig, spud_date, planned_td_ft, status)
  values (
    company,
    trim(well ->> 'name'),
    coalesce(trim(well ->> 'field'), ''),
    coalesce(trim(well ->> 'rig'), ''),
    (well ->> 'spud_date')::date,
    (well ->> 'planned_td_ft')::numeric,
    coalesce(well ->> 'status', 'planned'))
  returning id into new_id;

  insert into public.hole_sections
    (company_id, well_id, size_in, planned_start_ft, planned_end_ft, casing_size_in, planned_days)
  select company, new_id, s.size_in, s.planned_start_ft, s.planned_end_ft, s.casing_size_in,
         coalesce(s.planned_days, 0)
  from jsonb_to_recordset(coalesce(sections, '[]'::jsonb)) as s(
    size_in numeric, planned_start_ft numeric, planned_end_ft numeric,
    casing_size_in numeric, planned_days numeric);

  insert into public.plan_points (company_id, well_id, day, planned_depth_ft)
  select company, new_id, p.day, p.planned_depth_ft
  from jsonb_to_recordset(coalesce(plan, '[]'::jsonb)) as p(day numeric, planned_depth_ft numeric);

  return new_id;
end $$;

revoke execute on function public.create_well(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_well(jsonb, jsonb, jsonb) to authenticated;
