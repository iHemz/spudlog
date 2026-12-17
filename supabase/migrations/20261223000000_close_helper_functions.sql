-- Postgres lets every role run a new function unless execute is revoked from
-- public. These four helpers were granted to the API roles but never revoked
-- from public, so signed-out visitors (anon) could call them. They returned
-- nothing useful without a session, but signed-out visitors should get
-- nothing at all, as the grants migration intends.

revoke execute on function public.current_company_id() from public, anon;
revoke execute on function public.current_app_role() from public, anon;
revoke execute on function public.can_write() from public, anon;
revoke execute on function public.is_cost_bucket(text) from public, anon;
