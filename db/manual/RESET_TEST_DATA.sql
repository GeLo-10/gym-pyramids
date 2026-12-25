-- =====================================================================
-- RESET TEST DATA ONLY
-- Supabase -> SQL Editor -> New query -> paste this -> Run.
--
-- Deletes ONLY the test records created while debugging:
--   * the probe customer account 01099999999
--   * any order placed under that number or under the name ZZ Test Probe
-- Your real customers, real logins and real orders are untouched.
--
-- Section 1 only SELECTS, so you can see the damage before anything goes.
-- Run the file twice if you want: deletes are idempotent.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. LOOK FIRST - this is everything that exists right now
-- ---------------------------------------------------------------------
select 'orders' as table_name,
       count(*)  as total_rows
  from public.orders
union all
select 'customer_accounts', count(*) from public.customer_accounts;

select id,
       customer_name,
       customer_phone,
       created_at
  from public.orders
 order by created_at desc;

-- The exact rows this script will remove. If this comes back empty, there is
-- no test data left.
select 'WILL DELETE' as action, id, customer_name, customer_phone, created_at
  from public.orders
 where customer_phone = '01099999999'
    or customer_name  = 'ZZ Test Probe'
 order by created_at desc;


-- ---------------------------------------------------------------------
-- 2. DELETE - test orders first (they hang off the account)
-- ---------------------------------------------------------------------
delete from public.orders
 where customer_phone = '01099999999'
    or customer_name  = 'ZZ Test Probe';


-- ---------------------------------------------------------------------
-- 3. DELETE - the probe customer account itself
-- ---------------------------------------------------------------------
delete from public.customer_accounts
 where phone = '01099999999'
    or id    = 'ceb4e7a9-2cf0-4389-98cf-73172313ccb3';


-- ---------------------------------------------------------------------
-- 4. CHECK - both counts should show only your real data
-- ---------------------------------------------------------------------
select 'orders' as table_name, count(*) as remaining
  from public.orders
union all
select 'customer_accounts', count(*) from public.customer_accounts;

-- Should return 0 rows. If it returns anything, those are real orders.
select id, customer_name, customer_phone, created_at
  from public.orders
 where customer_phone = '01099999999'
    or customer_name  = 'ZZ Test Probe';
