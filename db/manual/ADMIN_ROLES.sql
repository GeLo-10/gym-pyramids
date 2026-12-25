-- ============================================================
-- ADMIN_ROLES.sql
-- Lets an OWNER add admins and promote admins to owners from
-- the admin Settings page. Admins cannot see or use that panel.
--
-- Safe to run more than once. Run it in Supabase SQL Editor.
-- ============================================================

create table if not exists public.admin_roles (
  email text primary key,
  role text not null check (role in ('owner', 'admin')),
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.admin_roles enable row level security;

-- Start with the current owner. Change this email if needed before running.
insert into public.admin_roles (email, role, display_name)
values ('talat444551@gmail.com', 'owner', 'Owner')
on conflict (email) do nothing;

-- Security-definer helper avoids row-level-security recursion on this table.
create or replace function public.gp_is_admin_owner()
returns boolean
language sql
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and role = 'owner'
  );
$$;

grant execute on function public.gp_is_admin_owner() to authenticated;

revoke all on public.admin_roles from anon;
grant select, insert, update, delete on public.admin_roles to authenticated;

drop policy if exists "GP Admin roles read"   on public.admin_roles;
drop policy if exists "GP Owner insert roles" on public.admin_roles;
drop policy if exists "GP Owner edit roles"   on public.admin_roles;
drop policy if exists "GP Owner remove roles" on public.admin_roles;

-- An admin can read only their own row. An owner can read everyone.
create policy "GP Admin roles read" on public.admin_roles
  for select to authenticated
  using (
    public.gp_is_admin_owner()
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

create policy "GP Owner insert roles" on public.admin_roles
  for insert to authenticated
  with check (public.gp_is_admin_owner());

create policy "GP Owner edit roles" on public.admin_roles
  for update to authenticated
  using (public.gp_is_admin_owner())
  with check (public.gp_is_admin_owner());

create policy "GP Owner remove roles" on public.admin_roles
  for delete to authenticated
  using (public.gp_is_admin_owner());

-- Verification: you should see at least one row, role = owner.
select email, role, display_name from public.admin_roles;
