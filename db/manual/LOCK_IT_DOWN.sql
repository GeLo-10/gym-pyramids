-- =====================================================================
-- LOCK THE LIVE DATABASE
-- Run this once in Supabase -> SQL Editor -> New query -> Run.
--
-- Why: right now the public browser key can read and WRITE the orders,
-- settings, products and offers tables. That means any visitor could open
-- the developer console and:
--   * read every customer's name, phone, email and home address
--   * read customer password hashes
--   * change an order status, or change what an order cost
--   * rewrite your prices, offers and contact details
--
-- This script keeps everything working exactly as it does now:
--   * the shop still reads products, settings and offers as a visitor
--   * you still read and write everything once you sign in as admin
--   * customers still place orders and still track their own orders,
--     because those go through the gp_ database functions, which are
--     security definer and are not affected by these rules
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ORDERS. Customers and admins only, through the right door.
-- ---------------------------------------------------------------------
alter table public.orders enable row level security;

drop policy if exists "GP Admin read orders"   on public.orders;
drop policy if exists "GP Admin write orders"  on public.orders;
drop policy if exists "GP Admin edit orders"   on public.orders;
drop policy if exists "GP Admin remove orders" on public.orders;

create policy "GP Admin read orders" on public.orders
  for select to authenticated using (true);

create policy "GP Admin write orders" on public.orders
  for insert to authenticated with check (true);

create policy "GP Admin edit orders" on public.orders
  for update to authenticated using (true) with check (true);

create policy "GP Admin remove orders" on public.orders
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 2. CUSTOMER ACCOUNTS. No public reading at all.
--
-- The app signs customers up and logs them in through the gp_ functions,
-- so it never needs to read this table directly. The public read that was
-- on here was exposing every password hash to anyone who knew the URL.
-- ---------------------------------------------------------------------
alter table public.customer_accounts enable row level security;

drop policy if exists "public read customer_accounts"  on public.customer_accounts;
drop policy if exists "public insert customer_accounts" on public.customer_accounts;
drop policy if exists "public update customer_accounts" on public.customer_accounts;
drop policy if exists "public delete customer_accounts" on public.customer_accounts;

-- Admin may read the list of accounts. Nothing is public.
drop policy if exists "GP Admin read customer accounts" on public.customer_accounts;
create policy "GP Admin read customer accounts" on public.customer_accounts
  for select to authenticated using (true);


-- ---------------------------------------------------------------------
-- 3. PRODUCTS. Visitors may look, only you may change.
-- ---------------------------------------------------------------------
alter table public.products enable row level security;

drop policy if exists "GP public read products"  on public.products;
drop policy if exists "GP Admin write products"  on public.products;
drop policy if exists "GP Admin edit products"   on public.products;
drop policy if exists "GP Admin remove products" on public.products;

create policy "GP public read products" on public.products
  for select to anon, authenticated using (true);

create policy "GP Admin write products" on public.products
  for insert to authenticated with check (true);

create policy "GP Admin edit products" on public.products
  for update to authenticated using (true) with check (true);

create policy "GP Admin remove products" on public.products
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 4. SETTINGS. Visitors read the site setup, only you change it.
-- ---------------------------------------------------------------------
alter table public.settings enable row level security;

drop policy if exists "GP public read settings" on public.settings;
drop policy if exists "GP Admin write settings" on public.settings;
drop policy if exists "GP Admin edit settings"  on public.settings;

create policy "GP public read settings" on public.settings
  for select to anon, authenticated using (true);

create policy "GP Admin write settings" on public.settings
  for insert to authenticated with check (true);

create policy "GP Admin edit settings" on public.settings
  for update to authenticated using (true) with check (true);


-- ---------------------------------------------------------------------
-- 5. OFFERS. The sale bar reads them, only you change them.
-- ---------------------------------------------------------------------
alter table public.offers enable row level security;

drop policy if exists "GP public read offers"  on public.offers;
drop policy if exists "GP Admin write offers"  on public.offers;
drop policy if exists "GP Admin edit offers"   on public.offers;
drop policy if exists "GP Admin remove offers" on public.offers;

create policy "GP public read offers" on public.offers
  for select to anon, authenticated using (true);

create policy "GP Admin write offers" on public.offers
  for insert to authenticated with check (true);

create policy "GP Admin edit offers" on public.offers
  for update to authenticated using (true) with check (true);

create policy "GP Admin remove offers" on public.offers
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 6. PROOF. Every line must read "protected" for the tables that hold
--    private data, and "public read" for the ones the shop needs to show.
-- ---------------------------------------------------------------------
select 'orders: no public access' as check,
       not exists (
         select 1 from pg_policies
          where schemaname = 'public' and tablename = 'orders'
            and 'anon' = any(roles)
       ) as ok;

select 'customer_accounts: no public access' as check,
       not exists (
         select 1 from pg_policies
          where schemaname = 'public' and tablename = 'customer_accounts'
            and ('anon' = any(roles) or 'public' = any(roles))
       ) as ok;

select 'products/settings/offers still public to read' as check,
       (select count(*) = 3 from pg_policies
         where schemaname = 'public'
           and policyname in ('GP public read products',
                              'GP public read settings',
                              'GP public read offers')) as ok;

-- Any table that is still wide open to the public key, if you have others.
select tablename, policyname, cmd, roles::text
  from pg_policies
 where schemaname = 'public'
   and ('anon' = any(roles) or 'public' = any(roles))
 order by tablename, policyname;
