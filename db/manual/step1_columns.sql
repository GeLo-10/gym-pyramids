-- =====================================================================
--  STEP 1 - new columns on orders
--  Fixes: "Could not find the 'shipping_governorate' column of 'orders'"
-- =====================================================================

alter table public.orders add column if not exists shipping_governorate     text;
alter table public.orders add column if not exists shipping_governorate_id  text;
alter table public.orders add column if not exists shipping_center          text;
alter table public.orders add column if not exists shipping_center_id       text;
alter table public.orders add column if not exists shipping_area            text;
alter table public.orders add column if not exists shipping_area_id         text;

-- Legacy two-level columns, kept in step with the new hierarchy.
alter table public.orders add column if not exists shipping_city     text;
alter table public.orders add column if not exists shipping_district text;

-- Searchable copy of the phone number, filled in automatically.
alter table public.orders add column if not exists customer_phone_key text;

create index if not exists orders_governorate_idx
  on public.orders (shipping_governorate_id);

create index if not exists orders_customer_phone_key_idx
  on public.orders (customer_phone_key);

-- Proof it worked:
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name   = 'orders'
   and column_name in (
     'shipping_governorate', 'shipping_governorate_id',
     'shipping_center',      'shipping_center_id',
     'shipping_area',        'shipping_area_id',
     'customer_phone_key'
   )
 order by column_name;
