-- ============================================================
-- FIX_USERS_ROLES.sql
-- Makes the admin "Users & Roles" page use REAL customer accounts.
--
-- Safe to run more than once.
-- Paste this into Supabase Dashboard > SQL Editor > New query > Run.
-- ============================================================

-- 1. Give customer accounts the two extra columns the admin list uses.
alter table public.customer_accounts
  add column if not exists role text not null default 'customer',
  add column if not exists status text not null default 'active',
  add column if not exists last_login timestamptz;

-- 2. Only people signed in with a Supabase Auth account (your admin login)
--    may read, edit or delete customers. The website's public anon key gets
--    nothing, so customer names, phones and password hashes stay private.
alter table public.customer_accounts enable row level security;

revoke all on public.customer_accounts from anon;
grant select, update, delete on public.customer_accounts to authenticated;

-- Remove the old public policies from the original starter migration.
drop policy if exists "public read customer_accounts"   on public.customer_accounts;
drop policy if exists "public insert customer_accounts" on public.customer_accounts;
drop policy if exists "public update customer_accounts" on public.customer_accounts;
drop policy if exists "public delete customer_accounts" on public.customer_accounts;

drop policy if exists "GP Admin read customer accounts"   on public.customer_accounts;
drop policy if exists "GP Admin edit customer accounts"   on public.customer_accounts;
drop policy if exists "GP Admin delete customer accounts" on public.customer_accounts;

create policy "GP Admin read customer accounts" on public.customer_accounts
  for select to authenticated using (true);

create policy "GP Admin edit customer accounts" on public.customer_accounts
  for update to authenticated using (true) with check (true);

create policy "GP Admin delete customer accounts" on public.customer_accounts
  for delete to authenticated using (true);

-- 3. Verification — you should see 3 columns and 3 admin policies.
select 'customer columns ready' as check,
       count(*) as found
from information_schema.columns
where table_schema = 'public'
  and table_name = 'customer_accounts'
  and column_name in ('email', 'role', 'status');

select 'admin-only policies ready' as check,
       count(*) as found
from pg_policies
where schemaname = 'public'
  and tablename = 'customer_accounts'
  and policyname like 'GP Admin%';
