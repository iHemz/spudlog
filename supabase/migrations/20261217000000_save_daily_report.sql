-- Saves a daily report, its activity lines and its NPT events in one
-- transaction. Wraps upsert_daily_report, so it keeps that function's rules:
-- idempotent on replay, and an older device edit never overwrites a newer one.
-- The report's NPT events are replaced as a set, like its activity lines.
-- Runs as the caller (security invoker), so RLS still applies.
--
--   npt  [{start_at, end_at, hours, category, vendor, description}]

create function public.save_daily_report(report jsonb, activities jsonb, npt jsonb)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  result text := public.upsert_daily_report(report, activities);
  rid uuid := (report ->> 'id')::uuid;
begin
  if result = 'stale' then
    return result;
  end if;

  delete from public.npt_events e where e.report_id = rid;
  insert into public.npt_events
    (company_id, well_id, report_id, start_at, end_at, hours, category, vendor, description)
  select public.current_company_id(), (report ->> 'well_id')::uuid, rid,
         n.start_at, n.end_at, n.hours, n.category, nullif(trim(n.vendor), ''),
         coalesce(n.description, '')
  from jsonb_to_recordset(coalesce(npt, '[]'::jsonb)) as n(
    start_at timestamptz, end_at timestamptz, hours numeric,
    category text, vendor text, description text);

  return result;
end $$;

revoke execute on function public.save_daily_report(jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.save_daily_report(jsonb, jsonb, jsonb) to authenticated;
