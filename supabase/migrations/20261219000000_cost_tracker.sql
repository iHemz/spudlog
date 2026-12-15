-- AFE cost tracker: budgets, vendors, contracts and cost lines per well.
--
-- A new role, cost, edits budgets, contracts and costs, and only reads the
-- drilling data. Admins and engineers edit both. Viewers read everything.
-- Committed, actual, variance and cash plan are computed from these rows on
-- read (ADR-004); only a line's amount is derived here, as quantity x rate.

-- ---------------------------------------------------------------------------
-- The cost role
-- ---------------------------------------------------------------------------

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('admin', 'engineer', 'cost', 'viewer'));
alter table public.invitations drop constraint invitations_role_check;
alter table public.invitations add constraint invitations_role_check
  check (role in ('admin', 'engineer', 'cost', 'viewer'));

create function public.can_write_costs() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.current_app_role() in ('admin', 'engineer', 'cost'), false)
$$;
revoke execute on function public.can_write_costs() from public, anon;
grant execute on function public.can_write_costs() to authenticated;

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
  if new_role not in ('admin', 'engineer', 'cost', 'viewer') then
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

-- Cost buckets of an AFE. Kept as a check list, like activity codes, until
-- operators' own buckets come in (same v1.1 item as activity codes).
create function public.is_cost_bucket(bucket text) returns boolean
language sql immutable set search_path = '' as $$
  select bucket in ('rig', 'drilling_services', 'mud', 'cement', 'casing_tubulars',
                    'logistics', 'security_community', 'contingency', 'other')
$$;
grant execute on function public.is_cost_bucket(text) to authenticated, service_role;

-- One row per well: how USD lines convert to naira, and when to warn.
create table public.well_settings (
  well_id           uuid primary key,
  company_id        uuid not null,
  fx_rate_usd_ngn   numeric(12, 4) check (fx_rate_usd_ngn > 0),
  overrun_warn_pct  numeric(5, 2) not null default 90 check (overrun_warn_pct > 0 and overrun_warn_pct <= 100),
  updated_at        timestamptz not null default now(),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade
);

-- The approved budget, by bucket and optionally by hole section.
create table public.afe_lines (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null,
  well_id        uuid not null,
  bucket         text not null check (public.is_cost_bucket(bucket)),
  section_id     uuid,
  budget_amount  numeric(16, 2) not null check (budget_amount >= 0),
  currency       text not null default 'NGN' check (currency in ('NGN', 'USD')),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (section_id, company_id) references public.hole_sections (id, company_id) on delete cascade,
  unique nulls not distinct (well_id, bucket, section_id, currency)
);

create table public.vendors (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references public.companies (id) on delete cascade,
  name          text not null check (length(trim(name)) > 0),
  service_type  text not null default '',
  unique (id, company_id)
);
create unique index vendors_name_idx on public.vendors (company_id, lower(trim(name)));

-- A vendor's rates on one well. The bucket is where its costs land, so
-- "Fill from DDRs" knows where a rig's day rate goes.
create table public.contracts (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null,
  vendor_id       uuid not null,
  well_id         uuid not null,
  bucket          text not null check (public.is_cost_bucket(bucket)),
  description     text not null default '',
  day_rate        numeric(14, 2) check (day_rate >= 0),
  standby_rate    numeric(14, 2) check (standby_rate >= 0),
  unit_rates      jsonb not null default '{}' check (jsonb_typeof(unit_rates) = 'object'),
  contract_value  numeric(16, 2) check (contract_value >= 0),
  currency        text not null default 'NGN' check (currency in ('NGN', 'USD')),
  start_date      date,
  end_date        date,
  check (end_date is null or start_date is null or end_date >= start_date),
  foreign key (vendor_id, company_id) references public.vendors (id, company_id) on delete cascade,
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  unique (id, company_id)
);

create table public.cost_lines (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null,
  well_id      uuid not null,
  vendor_id    uuid,
  contract_id  uuid,
  -- Set on lines filled from a DDR; deleting the report removes them.
  report_id    uuid,
  cost_date    date not null,
  bucket       text not null check (public.is_cost_bucket(bucket)),
  section_id   uuid,
  description  text not null default '',
  -- Which contract rate this charges: 'day', 'standby', a unit rate's name,
  -- or null for a manual amount. The ticket check compares like with like.
  rate_item    text,
  quantity     numeric(14, 4) not null default 1 check (quantity > 0),
  rate         numeric(16, 2) not null check (rate >= 0),
  amount       numeric(18, 2) generated always as (round(quantity * rate, 2)) stored,
  currency     text not null default 'NGN' check (currency in ('NGN', 'USD')),
  status       text not null default 'committed' check (status in ('committed', 'invoiced', 'paid')),
  ticket_ref   text not null default '',
  source       text not null default 'manual' check (source in ('manual', 'ddr', 'import')),
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  foreign key (well_id, company_id) references public.wells (id, company_id) on delete cascade,
  foreign key (vendor_id, company_id) references public.vendors (id, company_id) on delete set null (vendor_id),
  foreign key (contract_id, company_id) references public.contracts (id, company_id) on delete set null (contract_id),
  foreign key (report_id, company_id) references public.daily_reports (id, company_id) on delete cascade,
  foreign key (section_id, company_id) references public.hole_sections (id, company_id) on delete set null (section_id),
  check (source <> 'ddr' or report_id is not null)
);
create index cost_lines_well_date_idx on public.cost_lines (well_id, cost_date);

-- ---------------------------------------------------------------------------
-- Row Level Security: members read; admins, engineers and cost users write.
-- ---------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['well_settings', 'afe_lines', 'vendors', 'contracts', 'cost_lines']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "members read" on public.%I for select to authenticated
         using (company_id = (select public.current_company_id()))', t);
    execute format(
      'create policy "cost writers write" on public.%I for all to authenticated
         using (company_id = (select public.current_company_id()) and (select public.can_write_costs()))
         with check (company_id = (select public.current_company_id()) and (select public.can_write_costs()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- RPC: replace a well's AFE in one go (the setup screen saves the whole table)
-- ---------------------------------------------------------------------------

-- lines: [{bucket, section_id|null, budget_amount, currency}]. Security
-- invoker, so RLS decides who may; settings are upserted alongside.
create function public.save_afe(
  target_well uuid, lines jsonb, fx_rate numeric default null, warn_pct numeric default 90
) returns void
language plpgsql security invoker set search_path = '' as $$
declare company uuid;
begin
  select company_id into company from public.wells where id = target_well;
  if company is null then
    raise exception 'well not found' using errcode = 'P0002';
  end if;

  delete from public.afe_lines where well_id = target_well;
  insert into public.afe_lines (company_id, well_id, bucket, section_id, budget_amount, currency)
  select company, target_well, l ->> 'bucket', nullif(l ->> 'section_id', '')::uuid,
         (l ->> 'budget_amount')::numeric, coalesce(l ->> 'currency', 'NGN')
  from jsonb_array_elements(coalesce(lines, '[]'::jsonb)) as l;

  insert into public.well_settings (well_id, company_id, fx_rate_usd_ngn, overrun_warn_pct, updated_at)
  values (target_well, company, fx_rate, coalesce(warn_pct, 90), now())
  on conflict (well_id) do update
    set fx_rate_usd_ngn = excluded.fx_rate_usd_ngn,
        overrun_warn_pct = excluded.overrun_warn_pct,
        updated_at = now();
end $$;
revoke execute on function public.save_afe(uuid, jsonb, numeric, numeric) from public, anon;
grant execute on function public.save_afe(uuid, jsonb, numeric, numeric) to authenticated;
