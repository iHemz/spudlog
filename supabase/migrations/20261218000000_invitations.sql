-- Team invitations. An admin creates an invitation for an email address and
-- shares its link (WhatsApp, email, anything); the person signs up or signs
-- in with that address and joins the company with the invited role.
--
-- The token in the link is a random UUID (122 bits): knowing it is what lets
-- someone see the invitation. Accepting it also needs the signed-in user's
-- email to match, so a forwarded link is useless to anyone else.

create table public.invitations (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references public.companies (id) on delete cascade,
  email        text not null check (email = lower(trim(email)) and email like '%_@_%'),
  role         text not null default 'engineer' check (role in ('admin', 'engineer', 'viewer')),
  token        uuid not null unique default gen_random_uuid(),
  invited_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  accepted_at  timestamptz
);
-- One open invitation per address per company.
create unique index invitations_open_idx on public.invitations (company_id, email) where accepted_at is null;

alter table public.invitations enable row level security;

create policy "admins manage invitations" on public.invitations
  for all to authenticated
  using (company_id = (select public.current_company_id()) and (select public.current_app_role()) = 'admin')
  with check (company_id = (select public.current_company_id()) and (select public.current_app_role()) = 'admin');

grant select, insert, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;

-- What a join link shows before anyone signs in. Nothing for a used,
-- expired or unknown token.
create function public.invitation_preview(invite_token uuid)
returns table (company_name text, email text, role text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.name, i.email, i.role, i.expires_at
  from public.invitations i join public.companies c on c.id = i.company_id
  where i.token = invite_token and i.accepted_at is null and i.expires_at > now()
$$;
revoke execute on function public.invitation_preview(uuid) from public;
grant execute on function public.invitation_preview(uuid) to anon, authenticated;

-- Open invitations for the signed-in user's own email, for onboarding.
create function public.my_invitations()
returns table (token uuid, company_name text, role text)
language sql stable security definer set search_path = '' as $$
  select i.token, c.name, i.role
  from public.invitations i
  join public.companies c on c.id = i.company_id
  join auth.users u on u.id = auth.uid()
  where i.email = lower(u.email) and i.accepted_at is null and i.expires_at > now()
  order by i.created_at desc
$$;
revoke execute on function public.my_invitations() from public, anon;
grant execute on function public.my_invitations() to authenticated;

-- Joins the company. The caller must be signed in with the invited email and
-- not yet belong to a company.
create function public.accept_invitation(invite_token uuid, full_name text default '')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  invite public.invitations;
  caller_email text;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid()) then
    raise exception 'user already belongs to a company';
  end if;

  select * into invite from public.invitations
   where token = invite_token and accepted_at is null and expires_at > now()
   for update;
  if invite.id is null then
    raise exception 'invitation not found, used or expired';
  end if;

  select lower(email) into caller_email from auth.users where id = auth.uid();
  if caller_email is distinct from invite.email then
    raise exception 'invitation is for a different email address';
  end if;

  insert into public.profiles (id, company_id, full_name, role)
    values (auth.uid(), invite.company_id, coalesce(full_name, ''), invite.role);
  update public.invitations set accepted_at = now() where id = invite.id;
  return invite.company_id;
end $$;
revoke execute on function public.accept_invitation(uuid, text) from public, anon;
grant execute on function public.accept_invitation(uuid, text) to authenticated;

-- Admins change a colleague's role or remove them. Never themselves, so a
-- company always keeps the admin who is acting.
create function public.set_member_role(member uuid, new_role text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_app_role() is distinct from 'admin' then
    raise exception 'only admins can change roles';
  end if;
  if member = auth.uid() then
    raise exception 'you cannot change your own role';
  end if;
  if new_role not in ('admin', 'engineer', 'viewer') then
    raise exception 'unknown role %', new_role;
  end if;
  update public.profiles set role = new_role
   where id = member and company_id = public.current_company_id();
  if not found then
    raise exception 'no such member in your company';
  end if;
end $$;
revoke execute on function public.set_member_role(uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, text) to authenticated;

create function public.remove_member(member uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_app_role() is distinct from 'admin' then
    raise exception 'only admins can remove members';
  end if;
  if member = auth.uid() then
    raise exception 'you cannot remove yourself';
  end if;
  delete from public.profiles where id = member and company_id = public.current_company_id();
  if not found then
    raise exception 'no such member in your company';
  end if;
end $$;
revoke execute on function public.remove_member(uuid) from public, anon;
grant execute on function public.remove_member(uuid) to authenticated;

-- The caller's colleagues with their sign-in email (which lives in auth.users,
-- out of reach of the API), for the team page.
create function public.company_members()
returns table (id uuid, full_name text, role text, email text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, u.email
  from public.profiles p join auth.users u on u.id = p.id
  where p.company_id = public.current_company_id()
  order by p.role, lower(coalesce(nullif(p.full_name, ''), u.email))
$$;
revoke execute on function public.company_members() from public, anon;
grant execute on function public.company_members() to authenticated;
