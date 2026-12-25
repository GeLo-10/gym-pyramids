-- =====================================================================
-- FIX THE ORDER FUNCTION - and nothing else
-- Supabase -> SQL Editor -> New query -> paste this whole file -> Run.
--
-- This replaces exactly one function: public.gp_place_order.
-- It does not add columns, does not touch customer accounts, and does not
-- change any security policy.
--
-- Why it is needed: the version currently in the database still calls
-- gen_random_bytes(), which does not exist here, so every checkout fails with
--
--     function gen_random_bytes(integer) does not exist
--
-- Replaced with gen_random_uuid(), which is built in and needs no extension.
--
-- Safe to run more than once: create or replace is repeatable.
--
-- Also fixed inside this same function: it now sends `quantity` alongside
-- `qty` to gp_offer_savings. The helper currently in the database reads
-- `quantity`, so buy-one-get-one offers were silently saving 0.00.
-- =====================================================================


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
      'quantity',       (v_item->>'quantity')::integer,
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


-- =====================================================================
-- CHECKS - every line must read true
-- =====================================================================
select 'gp_place_order exists' as check,
       exists (select 1 from pg_proc
                where proname = 'gp_place_order' and pronamespace = 'public'::regnamespace) as ok;

select 'order function no longer calls gen_random_bytes' as check,
       not exists (select 1 from pg_proc
                    where proname = 'gp_place_order'
                      and pg_get_functiondef(oid) like '%gen_random_bytes%') as ok;

select 'gp_sale_price (used for pricing) exists' as check,
       exists (select 1 from pg_proc where proname = 'gp_sale_price') as ok;

select 'gp_offer_savings (used for offers) exists' as check,
       exists (select 1 from pg_proc where proname = 'gp_offer_savings') as ok;

select 'order can store the shipping location you picked' as check,
       (select count(*) from information_schema.columns
         where table_schema = 'public' and table_name = 'orders'
           and column_name in ('shipping_governorate','shipping_governorate_id',
                               'shipping_center','shipping_center_id',
                               'shipping_area','shipping_area_id')) = 6 as ok;

select 'function is executable by the shop front' as check,
       has_function_privilege('anon', 'public.gp_place_order(jsonb,jsonb,jsonb)', 'EXECUTE') as ok;
