-- Table and function privileges for Supabase's API roles.
--
-- Newer Supabase projects no longer grant the API roles access to new tables
-- in public by default, so every request failed with "permission denied" even
-- before RLS ran. Grant explicitly: privileges say which roles may touch a
-- table at all, and RLS policies then decide which rows.
--
--   anon           signed-out visitors: nothing
--   authenticated  signed-in users: read/write, narrowed by RLS
--   service_role   the secret key (seed script only): everything, bypasses RLS

grant usage on schema public to authenticated, service_role;

grant select on public.companies to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.wells, public.hole_sections, public.plan_points,
  public.daily_reports, public.report_activities, public.npt_events
  to authenticated;

grant all on all tables in schema public to service_role;

-- Used inside RLS policies, so the caller must be able to execute them.
grant execute on function public.current_company_id() to authenticated, service_role;
grant execute on function public.current_app_role() to authenticated, service_role;
grant execute on function public.can_write() to authenticated, service_role;
