-- =====================================================================
-- RUN THIS ONE FILE - everything the database needs
-- Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
--
-- PART A: gp_customer_salt      makes log in work
-- PART B: orders, email sign up, offers, security lockdown
--
-- Safe to run more than once. Everything here is repeatable.
-- =====================================================================


-- ================= PART A: LOGIN =================

-- =====================================================================
-- FIX LOGIN - give the client back its own salt
-- Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
--
-- WHY LOGIN IS BROKEN
-- -------------------
-- hashPassword() salts randomly on every call, so signing up stores
-- "salt1:hash1" and logging in sends "salt2:hash2". gp_customer_login
-- compares those two strings directly:
--
--     if v_hash <> p_password_hash then  raise 'gp:invalid_credentials'
--
-- Different salts mean different digests, so a correct password is rejected
-- every time. Running FIX_ALL_DATABASE.sql does NOT fix this - its login
-- function does the same string comparison.
--
-- WHAT THIS DOES
-- --------------
-- Adds one read-only function, public.gp_customer_salt, which returns the salt
-- half of the stored hash. The browser then re-derives the password with that
-- exact salt, so the digests match and log in works.
--
-- No password and no hash is ever returned, so nothing here weakens how
-- passwords are stored. It is safe to run more than once, and safe to run
-- before or after FIX_ALL_DATABASE.sql.
-- =====================================================================

-- A constant stand-in for "no such account". The browser cannot tell it from a
-- real salt, so asking about a phone number never says whether it is registered.
create or replace function public.gp_unknown_salt()
returns text
language sql
immutable
security definer
set search_path = ''
as $$ select 'b7f1c0d2e4a6495f8c3b1d7a5e2f6041' $$;

grant execute on function public.gp_unknown_salt() to anon, authenticated;


create or replace function public.gp_customer_salt(p_identifier text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text;
begin
  if p_identifier is null or length(btrim(p_identifier)) < 3 then
    return public.gp_unknown_salt();
  end if;

  -- Phone first: every account created so far registered with a phone number.
  select ca.password_hash into v_hash
    from public.customer_accounts ca
   where regexp_replace(coalesce(ca.phone, ''), '\D', '', 'g')
       = regexp_replace(p_identifier, '\D', '', 'g')
     and regexp_replace(coalesce(ca.phone, ''), '\D', '', 'g') <> ''
   limit 1;

  -- Email, once FIX_ALL_DATABASE.sql has added the column. Guarded so this
  -- file runs correctly either before or after that one.
  if v_hash is null and position('@' in btrim(p_identifier)) > 0 then
    if exists (select 1 from information_schema.columns
                where table_schema = 'public'
                  and table_name   = 'customer_accounts'
                  and column_name  = 'email') then
      select ca.password_hash into v_hash
        from public.customer_accounts ca
       where lower(btrim(coalesce(ca.email, ''))) = lower(btrim(p_identifier))
       limit 1;
    end if;
  end if;

  -- An unknown phone must look exactly like a known one. Returning null here
  -- would let anyone test which numbers have accounts.
  if v_hash is null then
    return public.gp_unknown_salt();
  end if;

  return split_part(v_hash, ':', 1);
end;
$$;

grant execute on function public.gp_customer_salt(text) to anon, authenticated;


-- =====================================================================
-- CHECKS - every line must read true
-- =====================================================================
select 'gp_customer_salt exists' as check,
       exists (select 1 from pg_proc
                where proname = 'gp_customer_salt'
                  and pronamespace = 'public'::regnamespace) as ok;

select 'it returns only the salt half' as check,
       exists (select 1 from pg_proc p
                where p.proname = 'gp_customer_salt'
                  and pg_get_functiondef(p.oid) like '%split_part(v_hash%') as ok;

select 'it never returns the stored hash' as check,
       not exists (select 1 from pg_proc p
                    where p.proname = 'gp_customer_salt'
                      and (pg_get_functiondef(p.oid) like '%return v_hash%'
                        or pg_get_functiondef(p.oid) like '%return ca.password_hash%')) as ok;

select 'it is executable by the shop front' as check,
       has_function_privilege('anon', 'public.gp_customer_salt(text)', 'EXECUTE') as ok;

select 'it only reads, never writes accounts' as check,
       not exists (select 1 from pg_proc p
                    where p.proname = 'gp_customer_salt'
                      and (pg_get_functiondef(p.oid) like '%insert into%'
                        or pg_get_functiondef(p.oid) like '%update %'
                        or pg_get_functiondef(p.oid) like '%delete from%')) as ok;



-- ================= PART B: ORDERS + EMAIL + SECURITY =================

-- =====================================================================
-- GYMPYRAMIDS - FIX EVERYTHING IN THE DATABASE
-- Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
--
-- Safe to run more than once: every statement is written to be repeatable.
--
-- What this single file does:
--   1. adds the order columns and the offers table that are missing
--   2. rebuilds gp_place_order WITHOUT gen_random_bytes, which does not
--      exist here and is why no customer could complete a checkout
--   3. adds email to customer accounts, so sign up and log in work by email
--   4. locks down the tables the public browser key can currently read and
--      write, including every customer name, phone, address and password hash
--
-- Before running, the shop keeps working exactly as it does now. The browser
-- also falls back to the older account functions on its own, so nothing
-- breaks if you leave this until later.
-- =====================================================================


-- =====================================================================
-- PART 1 - ORDERS AND OFFERS
-- =====================================================================

alter table public.orders add column if not exists applied_offer  jsonb;
alter table public.orders add column if not exists subtotal       numeric;
alter table public.orders add column if not exists shipping_fee   numeric not null default 0;
alter table public.orders add column if not exists notes          text;
alter table public.orders add column if not exists tracking_token text;
alter table public.orders add column if not exists customer_id    text;
alter table public.products add column if not exists sale_ends_at timestamptz;

-- ---------------------------------------------------------------------


-- ---------------------------------------------------------------------
-- The offers table
-- ---------------------------------------------------------------------
create table if not exists public.offers (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  kind             text not null check (kind in ('bogo','percent','fixed')),
  category         text not null default 'all',
  sleeve           text not null default 'any' check (sleeve in ('any','short','long')),
  buy_qty          integer,
  get_qty          integer,
  discount_percent numeric,
  discount_amount  numeric,
  starts_at        timestamptz,
  ends_at          timestamptz,
  is_active        boolean not null default true,
  usage_limit      integer,
  used_count       integer not null default 0,
  created_at       timestamptz not null default now(),
  constraint offers_bogo_check    check (kind <> 'bogo'    or (buy_qty > 0 and get_qty > 0)),
  constraint offers_percent_check check (kind <> 'percent' or (discount_percent > 0 and discount_percent <= 100)),
  constraint offers_fixed_check   check (kind <> 'fixed'   or discount_amount > 0),
  constraint offers_dates_check   check (ends_at is null or starts_at is null or ends_at > starts_at)
);

-- An offers table created before the sleeve option existed.
alter table public.offers add column if not exists sleeve text not null default 'any';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'offers_sleeve_check') then
    alter table public.offers add constraint offers_sleeve_check check (sleeve in ('any','short','long'));
  end if;
end $$;

alter table public.offers enable row level security;
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname='public' and tablename='offers'
  loop
    execute format('drop policy if exists %I on public.offers', pol.policyname);
  end loop;
end $$;

-- Customers may read running offers. Only a signed-in admin may change them.
create policy "GP Offers public read" on public.offers
  for select to anon using (is_active);
create policy "GP Offers admin all" on public.offers
  for all to authenticated using (true) with check (true);

grant select on public.offers to anon, authenticated;
grant insert, update, delete on public.offers to authenticated;

-- ---------------------------------------------------------------------


-- ---------------------------------------------------------------------
-- The real price, after any timed sale
-- ---------------------------------------------------------------------
create or replace function public.gp_sale_price(p_product_id text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when p.is_on_sale
            and p.sale_price is not null
            and p.sale_price > 0
            and p.sale_price < p.price
            and (p.sale_ends_at is null or p.sale_ends_at > now())
           then p.sale_price
           else p.price
         end
    from public.products p
   where p.id::text = p_product_id;
$$;
grant execute on function public.gp_sale_price(text) to anon, authenticated;

-- ---------------------------------------------------------------------


-- ---------------------------------------------------------------------
-- What one offer is worth against a given cart
-- ---------------------------------------------------------------------
create or replace function public.gp_offer_savings(
  p_offer_id text,
  p_items    jsonb
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  of_kind   text;
  of_cat    text;
  of_sleeve text;
  of_buy    integer;
  of_get    integer;
  of_pct    numeric;
  of_amount numeric;
  v_rows    jsonb := '[]'::jsonb;
  v_row     jsonb;
  v_qty     integer := 0;
  v_total   numeric := 0;
  v_savings numeric := 0;
  v_free    integer := 0;
  v_units   jsonb := '{}'::jsonb;
  v_left    integer;
  v_take    integer;
  v_after   numeric;
begin
  select o.kind, o.category, o.sleeve, o.buy_qty, o.get_qty,
         o.discount_percent, o.discount_amount
    into of_kind, of_cat, of_sleeve, of_buy, of_get, of_pct, of_amount
    from public.offers o
   where o.id::text = p_offer_id
     and o.is_active
     and (o.starts_at is null or o.starts_at <= now())
     and (o.ends_at   is null or o.ends_at   >  now())
     and (o.usage_limit is null or o.used_count < o.usage_limit);

  if not found then
    return jsonb_build_object('savings', 0, 'free_units', '{}'::jsonb);
  end if;

  of_cat    := coalesce(of_cat, 'all');
  of_sleeve := coalesce(of_sleeve, 'any');

  -- The quantity is read from either key on purpose. gp_place_order hands this
  -- function rows keyed "qty", while an earlier version of this function only
  -- looked at "quantity". The mismatch was silent: the row filter below threw
  -- every line away, so v_qty stayed 0, savings came back as 0, and NO offer
  -- was ever applied to an order. The customer was shown "1 free" in the cart
  -- and then charged the full amount. Accepting both keys makes the function
  -- correct no matter which shape the caller sends.
  for v_row in
    select jsonb_build_object(
             'id',   it->>'product_id',
             'unit', public.gp_sale_price(it->>'product_id'),
             'reg',  p.price,
             'qty',  coalesce(it->>'quantity', it->>'qty')::numeric
           )
      from jsonb_array_elements(p_items) it
      join public.products p on p.id::text = it->>'product_id'
     where (of_cat = 'all' or p.category = of_cat)
       and coalesce(it->>'quantity', it->>'qty') ~ '^[0-9]+$'
       and case
             when of_sleeve = 'any'  then true
             when of_sleeve = 'long' then exists (
                   select 1 from jsonb_array_elements_text(coalesce(p.tags,'[]'::jsonb)) t
                    where lower(t) like '%long%')
             else not exists (
                   select 1 from jsonb_array_elements_text(coalesce(p.tags,'[]'::jsonb)) t
                    where lower(t) like '%long%')
           end
  loop
    v_rows  := v_rows || jsonb_build_array(v_row);
    v_qty   := v_qty + (v_row->>'qty')::integer;
    v_total := v_total + (v_row->>'unit')::numeric * (v_row->>'qty')::integer;
  end loop;

  if v_qty = 0 then
    return jsonb_build_object('savings', 0, 'free_units', '{}'::jsonb);
  end if;

  -- Buy N get M: a group is N+M pieces, so "buy 2 get 1" needs three in the
  -- basket, and the cheapest qualifying pieces are the free ones.
  if of_kind = 'bogo' then
    of_buy := greatest(coalesce(of_buy, 2), 1);
    of_get := greatest(coalesce(of_get, 1), 1);
    v_free := (v_qty / (of_buy + of_get)) * of_get;

    if v_free > 0 then
      v_left := v_free;
      for v_row in
        select * from jsonb_array_elements(v_rows) r order by (r->>'unit')::numeric asc
      loop
        exit when v_left <= 0;
        v_take := least((v_row->>'qty')::integer, v_left);
        v_units := jsonb_set(v_units, array[v_row->>'id'],
                   to_jsonb(coalesce((v_units->>(v_row->>'id'))::integer, 0) + v_take));
        v_savings := v_savings + v_take * (v_row->>'unit')::numeric;
        v_left    := v_left - v_take;
      end loop;
    end if;

  -- Percentage off the normal price, but never worse than a timed sale the
  -- customer already qualifies for.
  elsif of_kind = 'percent' then
    if coalesce(of_pct, 0) > 0 then
      for v_row in select * from jsonb_array_elements(v_rows) loop
        v_after := least((v_row->>'unit')::numeric,
                         (v_row->>'reg')::numeric * (1 - of_pct / 100.0));
        v_savings := v_savings
          + greatest(0, (v_row->>'unit')::numeric - greatest(0, v_after))
          * (v_row->>'qty')::integer;
      end loop;
    end if;

  -- A fixed amount off, never more than the qualifying basket is worth.
  elsif of_kind = 'fixed' then
    v_savings := least(coalesce(of_amount, 0), v_total);
  end if;

  return jsonb_build_object(
    'savings',    round(greatest(v_savings, 0), 2),
    'free_units', coalesce(v_units, '{}'::jsonb)
  );
end;
$$;
grant execute on function public.gp_offer_savings(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------


-- ---------------------------------------------------------------------
-- Placing an order.
--
-- The orders table is closed to the public, which also blocks the insert the
-- checkout used to do. Rather than reopening the table - which would let
-- anyone write their own total or mark their own order delivered - the
-- browser calls this function and the DATABASE rebuilds the order: prices
-- come from products, the best live offer is chosen here, and the total is
-- worked out here. The browser only sends product ids and quantities.
-- ---------------------------------------------------------------------
create or replace function public.gp_place_order(
  p_customer jsonb,
  p_items    jsonb,
  p_coupon   jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name    text;
  v_phone   text;
  v_email   text;
  v_rows    jsonb := '[]'::jsonb;
  v_item    jsonb;
  v_id      text;
  v_unit    numeric;
  v_sub     numeric := 0;
  v_best_id text;
  v_nm      text;
  v_kind    text;
  v_save    numeric := 0;
  v_free    jsonb := '{}'::jsonb;
  v_c_kind  text;
  v_c_val   numeric;
  v_c_min   numeric;
  v_c_save  numeric := 0;
  v_fee     numeric := 0;
  v_scale   numeric;
  v_charged numeric;
  v_priced  jsonb;
  v_new     jsonb;
  v_out     jsonb;
  v_free_n  integer;
  v_ord_id  text;
  v_token   text;
  v_offer   record;
  v_eval    jsonb;
begin
  v_name  := btrim(coalesce(p_customer->>'full_name', ''));
  v_phone := btrim(coalesce(p_customer->>'phone', ''));
  v_email := btrim(coalesce(p_customer->>'email', ''));

  if v_name = '' then
    raise exception 'gp:name_required';
  end if;
  -- Egyptian mobiles are 11 digits starting 01. A delivery company cannot
  -- call anything else back.
  if v_phone !~ '^01[0-9]{9}$' then
    raise exception 'gp:bad_phone';
  end if;
  if jsonb_array_length(coalesce(p_items,'[]'::jsonb)) = 0 then
    raise exception 'gp:empty_cart';
  end if;
  if btrim(coalesce(p_customer->>'shipping_governorate','')) = '' then
    raise exception 'gp:location_required';
  end if;

  v_fee := coalesce((p_customer->>'shipping_fee')::numeric, 0);
  if v_fee < 0 or v_fee > 500 then
    v_fee := 0;   -- a tampered delivery fee is ignored, not honoured
  end if;

  -- Price every line from the database. The browser sends ids and
  -- quantities only, so a customer cannot post a 1 EGP t-shirt.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_id := v_item->>'product_id';
    if v_id is null or v_id = '' then
      raise exception 'gp:bad_item';
    end if;
    if (v_item->>'quantity') !~ '^[0-9]+$'
       or (v_item->>'quantity')::integer < 1
       or (v_item->>'quantity')::integer > 999 then
      raise exception 'gp:bad_quantity';
    end if;
    if not exists (select 1 from public.products p where p.id::text = v_id) then
      raise exception 'gp:unknown_product';
    end if;

    v_unit := public.gp_sale_price(v_id);
    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'product_id',     v_id,
      'qty',            (v_item->>'quantity')::integer,
      'unit',           v_unit,
      'selected_size',  nullif(btrim(coalesce(v_item->>'selected_size','')), ''),
      'selected_color', nullif(btrim(coalesce(v_item->>'selected_color','')), ''),
      'design_name',    nullif(btrim(coalesce(v_item->>'design_name','')), '')
    ));
    v_sub := v_sub + v_unit * (v_item->>'quantity')::integer;
  end loop;

  if v_sub <= 0 then
    raise exception 'gp:empty_cart';
  end if;

  -- The best live offer, decided here. Only the highest saving is applied,
  -- so a timed sale and an offer can never stack.
  for v_offer in
    select o.id, o.name, o.kind
      from public.offers o
     where o.is_active
       and (o.starts_at is null or o.starts_at <= now())
       and (o.ends_at   is null or o.ends_at   >  now())
       and (o.usage_limit is null or o.used_count < o.usage_limit)
  loop
    v_eval := public.gp_offer_savings(v_offer.id::text, v_rows);
    if coalesce((v_eval->>'savings')::numeric, 0) > v_save then
      v_save := coalesce((v_eval->>'savings')::numeric, 0);
      v_best_id := v_offer.id::text;
      v_nm   := v_offer.name;
      v_kind := v_offer.kind;
      v_free := coalesce(v_eval->'free_units', '{}'::jsonb);
    end if;
  end loop;

  -- The coupon, re-checked here rather than trusted from the browser.
  if nullif(btrim(coalesce(p_coupon->>'code','')), '') is not null then
    select c.type, c.value, c.min_order_amount
      into v_c_kind, v_c_val, v_c_min
      from public.coupons c
     where upper(c.code) = upper(btrim(p_coupon->>'code'))
       and c.is_active
       and (c.expiry_date is null or c.expiry_date::date >= current_date);

    if found and v_sub >= coalesce(v_c_min, 0) then
      if v_c_kind = 'percentage' then
        v_c_save := v_sub * least(100, greatest(0, v_c_val)) / 100.0;
      else
        v_c_save := least(greatest(0, v_c_val), v_sub);
      end if;
    end if;
  end if;

  -- A coupon can never be worth more than is left to pay.
  v_c_save := least(v_c_save, greatest(0, v_sub - v_save));

  -- Shape the line items so they always add up to the goods total:
  --   buy N get M : free_quantity says how many are free.
  --   percent/fixed : every price is scaled by the same factor.
  if v_save > 0 and v_kind = 'bogo' then
    v_priced := v_rows;
  elsif v_save > 0 then
    v_scale := greatest(0, v_sub - v_save) / v_sub;
    v_priced := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_priced := v_priced || jsonb_build_array(
        (v_item - 'unit') || jsonb_build_object('unit', round((v_item->>'unit')::numeric * v_scale, 2)));
    end loop;
  else
    v_priced := v_rows;
  end if;

  -- The coupon is one more even scale, so the items still add up.
  select coalesce(sum((e->>'unit')::numeric * (e->>'qty')::integer
                      - coalesce((v_free->>(e->>'product_id'))::numeric, 0) * (e->>'unit')::numeric), 0)
    into v_charged
    from jsonb_array_elements(v_priced) e;

  if v_c_save > 0 and v_charged > 0 then
    v_scale := greatest(0, v_charged - v_c_save) / v_charged;
    v_new := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(v_priced) loop
      v_new := v_new || jsonb_build_array(
        (v_item - 'unit') || jsonb_build_object('unit', round((v_item->>'unit')::numeric * v_scale, 2)));
    end loop;
    v_priced := v_new;
  end if;

  -- Both random values are generated up front so the same token can be stored
  -- and returned, and so the order id is readable while debugging.
  v_ord_id := 'GP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 9));
  v_token  := md5(random()::text || clock_timestamp()::text || v_ord_id);

  v_new := '[]'::jsonb;
  for v_item in select * from jsonb_array_elements(v_priced) loop
    v_free_n := coalesce((v_free->>(v_item->>'product_id'))::integer, 0);
    v_new := v_new || jsonb_build_array(jsonb_build_object(
      'id',             gen_random_uuid()::text,
      'product_id',     v_item->>'product_id',
      'name',           coalesce((select p.name  from public.products p where p.id::text = v_item->>'product_id'), 'Item'),
      'image',          coalesce((select p.image from public.products p where p.id::text = v_item->>'product_id'), ''),
      'price',          (v_item->>'unit')::numeric,
      'quantity',       (v_item->>'qty')::integer,
      'free_quantity',  nullif(v_free_n, 0),
      'selected_size',  v_item->'selected_size',
      'selected_color', v_item->'selected_color',
      'design_name',    v_item->'design_name'
    ));
  end loop;

  insert into public.orders (
    id,
    customer_name, customer_phone, customer_email,
    shipping_address, shipping_street, shipping_building, shipping_floor, shipping_landmark,
    shipping_governorate, shipping_governorate_id,
    shipping_center, shipping_center_id,
    shipping_area, shipping_area_id,
    shipping_city, shipping_district,
    shipping_fee, subtotal, total, items, applied_offer,
    status, payment_method, payment_status,
    notes, tracking_token, created_at
  )
  values (
    v_ord_id,
    v_name, v_phone, nullif(v_email, ''),
    coalesce(p_customer->>'address',''), p_customer->>'street',
    p_customer->>'building',            p_customer->>'floor',
    p_customer->>'landmark',
    p_customer->>'shipping_governorate', p_customer->>'shipping_governorate_id',
    p_customer->>'shipping_center',      p_customer->>'shipping_center_id',
    p_customer->>'shipping_area',        p_customer->>'shipping_area_id',
    p_customer->>'shipping_governorate', p_customer->>'shipping_area',
    v_fee,
    round(v_sub, 2),
    round(greatest(0, v_sub - v_save - v_c_save + v_fee), 2),
    v_new,
    case when v_save > 0
         then jsonb_build_object('id', v_best_id, 'name', v_nm, 'kind', v_kind, 'savings', round(v_save, 2))
         else null end,
    'not_delivered', 'cash', 'pending',
    nullif(btrim(coalesce(p_customer->>'notes','')), ''),
    v_token,
    now()
  )
  returning to_jsonb(orders.*) into v_out;

  -- An offer with a cap is now one use closer to it.
  if v_save > 0 and v_best_id is not null then
    update public.offers o set used_count = coalesce(o.used_count, 0) + 1
     where o.id::text = v_best_id;
  end if;

  return v_out;
end;
$$;
grant execute on function public.gp_place_order(jsonb, jsonb, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------


-- =====================================================================
-- PART 2 - EMAIL ON CUSTOMER ACCOUNTS
-- =====================================================================

alter table public.customer_accounts add column if not exists email     text;
alter table public.customer_accounts add column if not exists email_key text;

update public.customer_accounts
   set email_key = lower(btrim(coalesce(email, '')))
 where email_key is distinct from lower(btrim(coalesce(email, '')));

-- One account per email. Blank emails are left out, so an account that was
-- created before this change still works.
create unique index if not exists customer_accounts_email_key_uidx
  on public.customer_accounts (email_key)
  where email_key <> '';

create index if not exists customer_accounts_email_key_idx
  on public.customer_accounts (email_key);


-- ---------------------------------------------------------------------
-- 2. SIGN UP. Now takes the email as well.
-- ---------------------------------------------------------------------
drop function if exists public.gp_customer_signup(text, text, text);

create or replace function public.gp_customer_signup(
  p_name          text,
  p_phone         text,
  p_password_hash text,
  p_email         text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone_key text;
  v_email_key text;
  v_email     text;
  v_token     text;
  v_row       public.customer_accounts%rowtype;
begin
  if p_name is null or length(trim(p_name)) < 2 then
    raise exception 'gp:invalid_name';
  end if;

  v_phone_key := public.gp_phone_key(p_phone);
  if v_phone_key is null or length(v_phone_key) < 9 then
    raise exception 'gp:invalid_phone';
  end if;

  v_email := btrim(coalesce(p_email, ''));
  if v_email = '' or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'gp:invalid_email';
  end if;
  v_email_key := lower(v_email);

  if p_password_hash is null or length(p_password_hash) < 16 then
    raise exception 'gp:weak_password';
  end if;

  if exists (
    select 1 from public.customer_accounts ca
     where public.gp_phone_match(ca.phone, p_phone)
  ) then
    raise exception 'gp:phone_taken';
  end if;

  if exists (
    select 1 from public.customer_accounts ca
     where ca.email_key = v_email_key
  ) then
    raise exception 'gp:email_taken';
  end if;

  -- 244 bits of entropy, built from two UUIDs.
  v_token := gen_random_uuid()::text || gen_random_uuid()::text;

  insert into public.customer_accounts
    (id, name, email, email_key, phone, phone_key, password_hash, track_token)
  values
    (gen_random_uuid(), trim(p_name), v_email, v_email_key,
     trim(p_phone), v_phone_key, p_password_hash, v_token)
  returning * into v_row;

  return jsonb_build_object(
    'id',          v_row.id,
    'name',        v_row.name,
    'email',       v_row.email,
    'phone',       v_row.phone,
    'track_token', v_row.track_token
  );
end;
$$;

grant execute on function public.gp_customer_signup(text, text, text, text) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. LOG IN. Same two arguments as before, but the first one is now
--    "email or phone number". Whichever the customer remembers, it works.
--
--    The old function has to be dropped, not replaced: PostgreSQL refuses to
--    rename an input parameter, and the first argument used to be called
--    p_phone. Dropping and recreating is safe because the whole file runs in
--    one transaction and the grant below puts the permission back.
-- ---------------------------------------------------------------------
drop function if exists public.gp_customer_login(text, text);

create function public.gp_customer_login(
  p_identifier   text,
  p_password_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone_key text;
  v_email_key text;
  v_id        text;
  v_name      text;
  v_email     text;
  v_phone     text;
  v_hash      text;
  v_token     text;
begin
  if p_identifier is null or length(trim(p_identifier)) < 3 then
    raise exception 'gp:invalid_credentials';
  end if;

  v_email_key := lower(btrim(p_identifier));
  v_phone_key := public.gp_phone_key(p_identifier);

  -- A phone match is only attempted when the text really is a phone number,
  -- so an email can never be compared against a phone column.
  select ca.id::text, ca.name, ca.email, ca.phone, ca.password_hash, ca.track_token
    into v_id, v_name, v_email, v_phone, v_hash, v_token
    from public.customer_accounts ca
   where (v_phone_key is not null and public.gp_phone_match(ca.phone, p_identifier))
      or ca.email_key = v_email_key
   order by ca.id
   limit 1;

  -- A wrong password and an unknown email or phone give the same message on
  -- purpose, so the form cannot be used to find out who has an account.
  if v_id is null then
    raise exception 'gp:invalid_credentials';
  end if;

  if v_hash is null or p_password_hash is null or v_hash <> p_password_hash then
    raise exception 'gp:invalid_credentials';
  end if;

  return jsonb_build_object(
    'id',          v_id,
    'name',        v_name,
    'email',       v_email,
    'phone',       v_phone,
    'track_token', v_token
  );
end;
$$;

grant execute on function public.gp_customer_login(text, text) to anon, authenticated;


-- =====================================================================
-- PART 3 - LOCK THE TABLES DOWN
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ORDERS. Customers and admins only, through the right door.
--    Customers still order and still track their own orders, because those
--    go through the gp_ functions, which are security definer.
-- ---------------------------------------------------------------------
alter table public.orders enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname = 'public' and tablename = 'orders'
  loop
    execute format('drop policy if exists %I on public.orders', pol.policyname);
  end loop;
end $$;

create policy "GP Admin read orders" on public.orders
  for select to authenticated using (true);
create policy "GP Admin write orders" on public.orders
  for insert to authenticated with check (true);
create policy "GP Admin edit orders" on public.orders
  for update to authenticated using (true) with check (true);
create policy "GP Admin remove orders" on public.orders
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 2. CUSTOMER ACCOUNTS. No public access at all.
--
--    The public read that was on here exposed every customer password hash
--    to anyone who knew the URL. Sign up and log in go through the gp_
--    functions, so the app never needs to read this table directly.
-- ---------------------------------------------------------------------
alter table public.customer_accounts enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname = 'public' and tablename = 'customer_accounts'
  loop
    execute format('drop policy if exists %I on public.customer_accounts', pol.policyname);
  end loop;
end $$;

create policy "GP Admin read customer accounts" on public.customer_accounts
  for select to authenticated using (true);


-- ---------------------------------------------------------------------
-- 3. PRODUCTS. Visitors may look, only a signed in admin may change.
-- ---------------------------------------------------------------------
alter table public.products enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname = 'public' and tablename = 'products'
  loop
    execute format('drop policy if exists %I on public.products', pol.policyname);
  end loop;
end $$;

create policy "GP public read products" on public.products
  for select to anon, authenticated using (true);
create policy "GP Admin write products" on public.products
  for insert to authenticated with check (true);
create policy "GP Admin edit products" on public.products
  for update to authenticated using (true) with check (true);
create policy "GP Admin remove products" on public.products
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 4. SETTINGS. Visitors read the site setup, only an admin changes it.
-- ---------------------------------------------------------------------
alter table public.settings enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname = 'public' and tablename = 'settings'
  loop
    execute format('drop policy if exists %I on public.settings', pol.policyname);
  end loop;
end $$;

create policy "GP public read settings" on public.settings
  for select to anon, authenticated using (true);
create policy "GP Admin write settings" on public.settings
  for insert to authenticated with check (true);
create policy "GP Admin edit settings" on public.settings
  for update to authenticated using (true) with check (true);


-- ---------------------------------------------------------------------
-- 5. OFFERS. The sale bar reads them, only an admin changes them.
--    Inactive offers stay hidden from visitors.
-- ---------------------------------------------------------------------
alter table public.offers enable row level security;

do $$
declare pol record;
begin
  for pol in select policyname from pg_policies
              where schemaname = 'public' and tablename = 'offers'
  loop
    execute format('drop policy if exists %I on public.offers', pol.policyname);
  end loop;
end $$;

create policy "GP public read offers" on public.offers
  for select to anon, authenticated using (is_active);
create policy "GP Admin read offers" on public.offers
  for select to authenticated using (true);
create policy "GP Admin write offers" on public.offers
  for insert to authenticated with check (true);
create policy "GP Admin edit offers" on public.offers
  for update to authenticated using (true) with check (true);
create policy "GP Admin remove offers" on public.offers
  for delete to authenticated using (true);


-- ---------------------------------------------------------------------
-- 6. TABLE GRANTS.
--
--    Row level security alone is not enough: the public key still holds
--    table level privileges that were tested and confirmed to allow writing
--    prices, offers and order totals. Taking the privileges away as well
--    means a change to a policy can never quietly reopen the door.
--
--    This is safe. The gp_ functions are security definer, so they run as
--    the table owner and are not affected by these revokes.
-- ---------------------------------------------------------------------
revoke all on public.orders            from anon;
revoke all on public.customer_accounts from anon;
revoke all on public.products          from anon;
revoke all on public.settings          from anon;
revoke all on public.offers            from anon;

-- The shop reads these three as a visitor.
grant select on public.products to anon, authenticated;
grant select on public.settings to anon, authenticated;
grant select on public.offers   to anon, authenticated;

-- Orders and customer accounts are for signed in admins only.
revoke all on public.orders            from authenticated;
revoke all on public.customer_accounts from authenticated;
grant select, insert, update, delete on public.orders            to authenticated;
grant select, insert, update, delete on public.customer_accounts to authenticated;

-- Admins keep full control of the shop setup.
grant insert, update, delete on public.products to authenticated;
grant insert, update, delete on public.settings to authenticated;
grant insert, update, delete on public.offers   to authenticated;


-- =====================================================================
-- PART 4 - PROOF. Every line below must read true.
-- =====================================================================

-- Nothing anywhere may call gen_random_bytes any more.
select 'order function no longer calls gen_random_bytes' as check,
       not exists (
         select 1 from pg_proc
          where proname = 'gp_place_order'
            and prosrc like '%gen_random_bytes%'
       ) as ok;

-- The private tables are closed to the public key.
select 'orders and customer accounts closed to the public key' as check,
       not exists (
         select 1 from pg_policies
          where schemaname = 'public'
            and tablename in ('orders', 'customer_accounts')
            and ('anon' = any(roles) or 'public' = any(roles))
       ) as ok;

-- The shop can still read what it needs to show.
select 'shop can still read products, settings and offers' as check,
       exists (select 1 from pg_policies
                where schemaname = 'public'
                  and policyname = 'GP public read products'
                  and 'anon' = any(roles))
     and exists (select 1 from pg_policies
                where schemaname = 'public'
                  and policyname = 'GP public read settings'
                  and 'anon' = any(roles))
     and exists (select 1 from pg_policies
                where schemaname = 'public'
                  and policyname = 'GP public read offers'
                  and 'anon' = any(roles)) as ok;

-- Row level security is actually switched on.
select 'row level security enabled on all five tables' as check,
       count(*) = 5 as ok
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public'
   and c.relname in ('orders','customer_accounts','products','settings','offers')
   and c.relrowsecurity;

-- The account functions are the new email versions.
select 'sign up takes an email' as check,
       exists (select 1 from pg_proc
                where proname = 'gp_customer_signup' and pronargs = 4) as ok;

select 'log in takes an email or a phone number' as check,
       exists (select 1 from pg_proc
                where proname = 'gp_customer_login' and pronargs = 2) as ok;

select 'accounts hold an email' as check,
       exists (select 1 from information_schema.columns
                where table_schema = 'public'
                  and table_name   = 'customer_accounts'
                  and column_name  = 'email') as ok;

-- Anything still readable or writable by the public key, listed out.
-- After running this file only the three public read rules should appear.
select tablename, policyname, cmd, roles::text
  from pg_policies
 where schemaname = 'public'
   and ('anon' = any(roles) or 'public' = any(roles))
 order by tablename, policyname;

-- The real proof that an offer actually takes money off.
--
-- This is the check that would have caught the bug where the order function
-- handed rows keyed "qty" while the offer function read "quantity", so every
-- line was thrown away and NO offer was ever applied. A customer was shown
-- "1 free" in the cart and then charged the full amount.
--
-- It prices one real basket through the real function and insists a full
-- buy-N-get-M group comes out with a free piece. If no live buy-N-get-M offer
-- exists yet it says so and moves on rather than failing.
do $$
declare
  v_offer record;
  v_prod  record;
  v_res   jsonb;
  v_group integer;
  v_free  integer;
begin
  select * into v_offer
    from public.offers
   where is_active
     and kind = 'bogo'
     and coalesce(buy_qty, 0) >= 2
     and coalesce(get_qty, 0) >= 1
   limit 1;

  if v_offer.id is null then
    raise notice 'SKIPPED: no live buy N get M offer exists to test with.';
    return;
  end if;

  select p.* into v_prod
    from public.products p
   where v_offer.category = 'all' or p.category = v_offer.category
   limit 1;

  if v_prod.id is null then
    raise notice 'SKIPPED: no product matches that offer.';
    return;
  end if;

  v_group := v_offer.buy_qty + v_offer.get_qty;

  -- Deliberately keyed "qty", the way gp_place_order really sends it.
  v_res  := public.gp_offer_savings(
              v_offer.id::text,
              jsonb_build_array(jsonb_build_object(
                'product_id', v_prod.id::text,
                'qty',        v_group)));

  v_free := coalesce((v_res->'free_units' ->> v_prod.id::text)::integer, 0);

  if v_free < 1 then
    raise exception 'FAILED: buy % get % free was not applied to "%" - free units came back as %',
      v_offer.buy_qty, v_offer.get_qty, v_prod.name, v_free;
  end if;

  raise notice 'PASSED: buy % get % free applied to "%" - % of % pieces free, saving EGP %',
    v_offer.buy_qty, v_offer.get_qty, v_prod.name, v_free, v_group,
    round(coalesce((v_res->>'savings')::numeric, 0), 2);
end $$;
