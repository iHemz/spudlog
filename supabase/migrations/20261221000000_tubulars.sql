-- OCTG and tally manager: item catalogue, stock locations and movements,
-- running tallies and each well's string needs.
--
-- A new role, materials, receives and moves pipe and builds tallies, and only
-- reads the drilling data and costs. Admins and engineers can do the same.
-- Stock at a location, cumulative depths, collar positions and shortages are
-- computed from these rows on read (ADR-004); nothing here stores them.

-- ---------------------------------------------------------------------------
-- The materials role
-- ---------------------------------------------------------------------------

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'engineer', 'cost', 'materials', 'viewer'));
alter table public.invitations drop constraint invitations_role_check;
alter table public.invitations add constraint invitations_role_check
  check (role in ('admin', 'engineer', 'cost', 'materials', 'viewer'));

create function public.can_write_tubulars() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() in ('admin', 'engineer', 'materials'), false)
$$;
revoke execute on function public.can_write_tubulars() from public, anon;
grant execute on function public.can_write_tubulars() to authenticated;

create or replace function public.set_member_role(member uuid, new_role text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_app_role() is distinct from 'admin' then
    raise exception 'only admins can change roles';
  end if;
  if member = auth.uid() then
    raise exception 'you cannot change your own role';
  end if;
  if new_role not in ('admin', 'engineer', 'cost', 'materials', 'viewer') then
    raise exception 'unknown role %', new_role;
  end if;
  update public.profiles set role = new_role
   where id = member and company_id = public.current_company_id();
  if not found then
    raise exception 'no such member in your company';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One row per kind of pipe or accessory. The app builds standard_name from
-- the fields (9-5/8" 47 lb/ft L80 BTC casing, R3) and checks the values; an
-- item with only a description is the free-text fallback, kept for cleanup.
create table public.items (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references public.companies (id) on delete cascade,
  type           text not null check (type in ('casing', 'tubing', 'pup', 'crossover', 'accessory')),
  od_in          numeric(7, 4) check (od_in > 0 and od_in < 60),
  weight_lbft    numeric(7, 2) check (weight_lbft > 0 and weight_lbft < 1000),
  grade          text not null default '',
  connection     text not null default '',
  range          text not null default '' check (range in ('', 'R1', 'R2', 'R3')),
  description    text not null default '',
  standard_name  text not null check (length(trim(standard_name)) > 0),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (id, company_id)
);
create unique index items_name_idx on public.items (company_id, lower(trim(standard_name)));

-- Where pipe is: the company's yards, each well, and vendors (inspection,
-- threading, returns). A well has at most one location.
create table public.locations (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references public.companies (id) on delete cascade,
  name        text not null check (length(trim(name)) > 0),
  kind        text not null check (kind in ('yard', 'well', 'vendor')),
  well_id     uuid,
  check ((kind = 'well') = (well_id is not null)),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  unique (id, company_id),
  unique (well_id)
);
create unique index locations_name_idx on public.locations (company_id, lower(trim(name)));

-- A run tally: the string as measured on the rack, in running order.
create table public.tallies (
  id                 uuid primary key default gen_random_uuid(),
  company_id         uuid not null,
  well_id            uuid not null,
  section_id         uuid,
  string_name        text not null check (length(trim(string_name)) > 0),
  target_shoe_ft     numeric(9, 2) check (target_shoe_ft > 0),
  target_hanger_ft   numeric(9, 2) check (target_hanger_ft >= 0),
  rkb_elevation_ft   numeric(8, 2),
  status             text not null default 'draft' check (status in ('draft', 'run')),
  run_on             date,
  check ((status = 'run') = (run_on is not null)),
  -- For the offline queue: an older edit never overwrites a newer one.
  client_updated_at  timestamptz not null default now(),
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (section_id, company_id) references public.hole_sections (id, company_id) on delete set null (section_id),
  unique (id, company_id)
);

create table public.tally_lines (
  id                  uuid primary key default gen_random_uuid(),
  company_id          uuid not null,
  tally_id            uuid not null,
  position            integer not null check (position > 0),
  item_id             uuid,
  joint_no            text not null default '',
  measured_length_ft  numeric(7, 2) not null check (measured_length_ft > 0 and measured_length_ft < 100),
  kind                text not null default 'joint' check (kind in ('joint', 'pup', 'shoe', 'collar', 'accessory')),
  note                text not null default '',
  foreign key (tally_id, company_id) references public.tallies (id, company_id) on delete cascade,
  foreign key (item_id, company_id) references public.items (id, company_id) on delete restrict,
  unique (tally_id, position)
);

-- Pipe received, moved, returned, rejected, corrected or run in a well. From
-- or to is empty where pipe enters or leaves the company's stock.
create table public.movements (
  id                uuid primary key default gen_random_uuid(),
  company_id        uuid not null,
  item_id           uuid not null,
  from_location_id  uuid,
  to_location_id    uuid,
  kind              text not null check (kind in ('receipt', 'transfer', 'return', 'reject', 'correction', 'run')),
  joints            integer not null check (joints >= 0),
  length_ft         numeric(10, 2) check (length_ft >= 0),
  moved_on          date not null,
  reference         text not null default '',
  note              text not null default '',
  -- Set on the movement a run tally records; un-running the tally removes it.
  tally_id          uuid,
  created_by        uuid references auth.users (id) on delete set null,
  created_at        timestamptz not null default now(),
  check (joints > 0 or coalesce(length_ft, 0) > 0),
  check (from_location_id is distinct from to_location_id),
  check (case kind
    when 'receipt'    then from_location_id is null and to_location_id is not null
    when 'transfer'   then from_location_id is not null and to_location_id is not null
    when 'return'     then from_location_id is not null and to_location_id is not null
    when 'reject'     then from_location_id is not null
    when 'run'        then from_location_id is not null and to_location_id is null and tally_id is not null
    when 'correction' then (from_location_id is null) <> (to_location_id is null) and length(trim(note)) > 0
  end),
  foreign key (item_id, company_id) references public.items (id, company_id) on delete restrict,
  foreign key (from_location_id, company_id) references public.locations (id, company_id) on delete restrict,
  foreign key (to_location_id, company_id) references public.locations (id, company_id) on delete restrict,
  foreign key (tally_id, company_id) references public.tallies (id, company_id) on delete cascade
);
create index movements_item_idx on public.movements (company_id, item_id);

-- Joints a well needs per string, planned by the office.
create table public.string_needs (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null,
  well_id        uuid not null,
  section_id     uuid,
  item_id        uuid not null,
  joints_needed  integer not null check (joints_needed > 0),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (section_id, company_id) references public.hole_sections (id, company_id) on delete cascade,
  foreign key (item_id, company_id) references public.items (id, company_id) on delete restrict,
  unique nulls not distinct (well_id, section_id, item_id)
);

-- ---------------------------------------------------------------------------
-- Row Level Security: members read; admins, engineers and materials write.
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['items', 'locations', 'tallies', 'tally_lines', 'movements', 'string_needs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "members read" on public.%I for select to authenticated
         using (company_id = (select public.current_company_id()))', t);
    execute format(
      'create policy "tubulars writers write" on public.%I for all to authenticated
         using (company_id = (select public.current_company_id()) and (select public.can_write_tubulars()))
         with check (company_id = (select public.current_company_id()) and (select public.can_write_tubulars()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
