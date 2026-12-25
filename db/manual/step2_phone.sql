-- =====================================================================
--  STEP 2 - phone matching + automatic phone_key
--
--  The same person may type 01001234567, +201001234567 or 00201001234567,
--  so orders are matched on digits only, allowing a country-code difference.
-- =====================================================================

create or replace function public.gp_phone_key(p_raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(coalesce(p_raw, ''), '[^0-9]', '', 'g'), '');
$$;

create or replace function public.gp_phone_match(p_a text, p_b text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    length(public.gp_phone_key(p_a)) >= 9
    and length(public.gp_phone_key(p_b)) >= 9
    and (
      public.gp_phone_key(p_a) = public.gp_phone_key(p_b)
      or public.gp_phone_key(p_a) like '%' || public.gp_phone_key(p_b)
      or public.gp_phone_key(p_b) like '%' || public.gp_phone_key(p_a)
    );
$$;

-- Keep orders.customer_phone_key in step with orders.customer_phone.
create or replace function public.gp_orders_sync_phone_key()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.customer_phone_key := public.gp_phone_key(new.customer_phone);
  return new;
end;
$$;

drop trigger if exists gp_orders_sync_phone_key on public.orders;

create trigger gp_orders_sync_phone_key
  before insert or update of customer_phone on public.orders
  for each row execute function public.gp_orders_sync_phone_key();

-- Backfill the rows that already exist.
update public.orders
   set customer_phone_key = public.gp_phone_key(customer_phone)
 where customer_phone_key is distinct from public.gp_phone_key(customer_phone);
