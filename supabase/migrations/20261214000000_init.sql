-- Spudlog v1 schema: companies, users, wells, plans, daily drilling reports, NPT.
--
-- Tenancy: every row carries company_id and Row Level Security limits each user
-- to their own company. Child rows reference their parent by (id, company_id),
-- so a row can never point at another company's well.
--
-- Derived numbers (ROP, cumulative days, NPT totals, lookahead) are not stored:
-- the app computes them from these rows (src/lib/drilling/calc.ts).


-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.companies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  created_at  timestamptz not null default now()
);

-- One profile per Supabase Auth user. v1: a user belongs to one company.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  company_id  uuid not null references public.companies (id) on delete cascade,
  full_name   text not null default '',
  -- admin: manages users and wells; engineer: enters reports; viewer: reads, exports.
  role        text not null default 'viewer' check (role in ('admin', 'engineer', 'viewer')),
  created_at  timestamptz not null default now()
);
create index profiles_company_idx on public.profiles (company_id);

create table public.wells (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  name           text not null check (length(trim(name)) > 0),
  field          text not null default '',
  rig            text not null default '',
  spud_date      date,
  planned_td_ft  numeric(8, 1) check (planned_td_ft > 0),
  status         text not null default 'planned'
                 check (status in ('planned', 'drilling', 'completed', 'suspended')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, name)
);

create table public.hole_sections (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null,
  well_id           uuid not null,
  size_in           numeric(5, 3) not null check (size_in > 0),
  planned_start_ft  numeric(8, 1) not null check (planned_start_ft >= 0),
  planned_end_ft    numeric(8, 1) not null,
  casing_size_in    numeric(5, 3) check (casing_size_in > 0),
  planned_days      numeric(5, 1) not null default 0 check (planned_days >= 0),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  unique (id, company_id),
  check (planned_end_ft > planned_start_ft)
);
create index hole_sections_well_idx on public.hole_sections (well_id);

create table public.plan_points (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null,
  well_id           uuid not null,
  day               numeric(5, 1) not null check (day >= 0),
  planned_depth_ft  numeric(8, 1) not null check (planned_depth_ft >= 0),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  unique (well_id, day)
);

create table public.daily_reports (
  -- The id is generated on the device, so a report saved offline and synced
  -- twice is the same row (idempotent upsert), never a duplicate.
  id                 uuid primary key,
  company_id         uuid not null,
  well_id            uuid not null,
  report_date        date not null,
  depth_0600_ft      numeric(8, 1) not null check (depth_0600_ft >= 0),
  footage_ft         numeric(8, 1) not null default 0,
  section_id         uuid,
  mud_weight_ppg     numeric(4, 2) check (mud_weight_ppg > 0),
  losses_bbl         numeric(8, 1) check (losses_bbl >= 0),
  bit_bha            text not null default '',
  remarks            text not null default '',
  created_by         uuid references auth.users (id) on delete set null,
  -- When the engineer last edited it on the device; newer edits win on sync.
  client_updated_at  timestamptz not null default now(),
  synced_at          timestamptz not null default now(),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (section_id, company_id) references public.hole_sections (id, company_id),
  unique (id, company_id),
  unique (well_id, report_date)
);

create table public.report_activities (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null,
  report_id    uuid not null,
  line_no      smallint not null,
  from_time    time not null,
  to_time      time not null,
  hours        numeric(4, 2) not null check (hours > 0 and hours <= 24),
  code         text not null
               check (code in ('drilling', 'tripping', 'casing', 'cementing', 'circulating', 'npt', 'other')),
  description  text not null default '',
  foreign key (report_id, company_id) references public.daily_reports (id, company_id) on delete cascade,
  unique (report_id, line_no)
);

create table public.npt_events (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null,
  well_id      uuid not null,
  report_id    uuid,
  start_at     timestamptz not null,
  end_at       timestamptz not null,
  hours        numeric(6, 2) not null check (hours > 0),
  category     text not null
               check (category in ('equipment', 'waiting', 'downhole', 'weather', 'logistics', 'other')),
  vendor       text,
  description  text not null default '',
  created_at   timestamptz not null default now(),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (report_id, company_id) references public.daily_reports (id, company_id) on delete set null (report_id),
  check (end_at > start_at)
);
create index npt_events_well_idx on public.npt_events (well_id);

-- ---------------------------------------------------------------------------
-- Who is asking: the caller's company and role, read once per statement.
-- security definer so the lookup itself is not blocked by RLS on profiles.
-- ---------------------------------------------------------------------------

create function public.current_company_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select company_id from public.profiles where id = auth.uid()
$$;

create function public.current_app_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function public.can_write() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() in ('admin', 'engineer'), false)
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.companies          enable row level security;
alter table public.profiles           enable row level security;
alter table public.wells              enable row level security;
alter table public.hole_sections      enable row level security;
alter table public.plan_points        enable row level security;
alter table public.daily_reports      enable row level security;
alter table public.report_activities  enable row level security;
alter table public.npt_events         enable row level security;

create policy "members read their company" on public.companies
  for select to authenticated using (id = (select public.current_company_id()));

create policy "members read colleagues" on public.profiles
  for select to authenticated using (company_id = (select public.current_company_id()));
create policy "admins manage profiles" on public.profiles
  for update to authenticated
  using (company_id = (select public.current_company_id()) and (select public.current_app_role()) = 'admin')
  with check (company_id = (select public.current_company_id()));

-- Same two policies on every well-data table: members read, engineers/admins write.
do $$
declare t text;
begin
  foreach t in array array['wells', 'hole_sections', 'plan_points', 'daily_reports', 'report_activities', 'npt_events']
  loop
    execute format(
      'create policy "members read" on public.%I for select to authenticated
         using (company_id = (select public.current_company_id()))', t);
    execute format(
      'create policy "writers write" on public.%I for all to authenticated
         using (company_id = (select public.current_company_id()) and (select public.can_write()))
         with check (company_id = (select public.current_company_id()) and (select public.can_write()))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- First sign-in: a user with no company creates one and becomes its admin.
create function public.bootstrap_company(company_name text, full_name text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_company uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'user already belongs to a company';
  end if;
  insert into public.companies (name) values (company_name) returning id into new_company;
  insert into public.profiles (id, company_id, full_name, role)
    values (auth.uid(), new_company, full_name, 'admin');
  return new_company;
end $$;
revoke execute on function public.bootstrap_company(text, text) from public, anon;
grant execute on function public.bootstrap_company(text, text) to authenticated;

-- Saves a daily report and its activity lines in one transaction. Called by
-- the offline sync queue, so it is idempotent: replaying the same payload is a
-- no-op, and an older device edit never overwrites a newer one.
-- Runs as the caller (security invoker), so RLS still applies.
create function public.upsert_daily_report(report jsonb, activities jsonb)
returns text
language plpgsql security invoker set search_path = '' as $$
declare
  company uuid := public.current_company_id();
  incoming timestamptz := (report ->> 'client_updated_at')::timestamptz;
  existing timestamptz;
begin
  if company is null or not public.can_write() then
    raise exception 'not allowed to write reports';
  end if;

  select client_updated_at into existing
    from public.daily_reports where id = (report ->> 'id')::uuid;
  if existing is not null and existing >= incoming then
    return 'stale';  -- the server already holds this edit or a newer one
  end if;

  insert into public.daily_reports (
    id, company_id, well_id, report_date, depth_0600_ft, footage_ft, section_id,
    mud_weight_ppg, losses_bbl, bit_bha, remarks, created_by, client_updated_at, synced_at)
  values (
    (report ->> 'id')::uuid, company, (report ->> 'well_id')::uuid,
    (report ->> 'report_date')::date, (report ->> 'depth_0600_ft')::numeric,
    coalesce((report ->> 'footage_ft')::numeric, 0), (report ->> 'section_id')::uuid,
    (report ->> 'mud_weight_ppg')::numeric, (report ->> 'losses_bbl')::numeric,
    coalesce(report ->> 'bit_bha', ''), coalesce(report ->> 'remarks', ''),
    auth.uid(), incoming, now())
  on conflict (id) do update set
    report_date = excluded.report_date,
    depth_0600_ft = excluded.depth_0600_ft,
    footage_ft = excluded.footage_ft,
    section_id = excluded.section_id,
    mud_weight_ppg = excluded.mud_weight_ppg,
    losses_bbl = excluded.losses_bbl,
    bit_bha = excluded.bit_bha,
    remarks = excluded.remarks,
    client_updated_at = excluded.client_updated_at,
    synced_at = now();

  delete from public.report_activities where report_id = (report ->> 'id')::uuid;
  insert into public.report_activities (
    company_id, report_id, line_no, from_time, to_time, hours, code, description)
  select company, (report ->> 'id')::uuid, (a.ordinality)::smallint,
         (a.value ->> 'from_time')::time, (a.value ->> 'to_time')::time,
         (a.value ->> 'hours')::numeric, a.value ->> 'code', coalesce(a.value ->> 'description', '')
  from jsonb_array_elements(activities) with ordinality as a(value, ordinality);

  return case when existing is null then 'created' else 'updated' end;
end $$;
revoke execute on function public.upsert_daily_report(jsonb, jsonb) from public, anon;
grant execute on function public.upsert_daily_report(jsonb, jsonb) to authenticated;
