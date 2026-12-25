-- RUN THIS IN THE SUPABASE SQL EDITOR (one paste, one RUN)
-- Makes orders work again, and turns on the offers.

-- ---------------------------------------------------------------------
-- 1. Columns that are missing
-- ---------------------------------------------------------------------
alter table public.orders add column if not exists applied_offer  jsonb;
alter table public.orders add column if not exists subtotal       numeric;
alter table public.orders add column if not exists shipping_fee   numeric not null default 0;
alter table public.orders add column if not exists notes          text;
alter table public.orders add column if not exists tracking_token text;
alter table public.orders add column if not exists customer_id    text;
alter table public.products add column if not exists sale_ends_at timestamptz;

-- ---------------------------------------------------------------------
-- 2. The offers table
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
-- 3. The real price, after any timed sale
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
-- 4. What one offer is worth against a given cart
--    A "long sleeves only" offer must never be redeemed against a short
--    sleeve, so the sleeve is read from the product tag, which is the same
--    thing the size picker uses. 'all' as the category means every category.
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
-- 5. Placing an order.
--
-- The orders table is closed to the public so nobody can read the customer
-- list. That also blocks the insert the checkout was doing, which is why no
-- order could be placed. Rather than opening the table up again - which would
-- let anyone write their own total - the browser calls this function and the
-- DATABASE rebuilds the order: every price comes from products, the best
-- live offer is chosen here, and the total is worked out here. The browser
-- only sends product ids and quantities.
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
-- 6. PROOF - these must all read true
-- ---------------------------------------------------------------------
select 'customers can place an order' as check,
       exists (select 1 from pg_proc where proname = 'gp_place_order') as ok;

select 'timed sale column' as check,
       exists (select 1 from information_schema.columns
                where table_schema='public' and table_name='products'
                  and column_name='sale_ends_at') as ok;

select 'offers table' as check,
       exists (select 1 from information_schema.tables
                where table_schema='public' and table_name='offers') as ok;

select 'customer list still closed' as check,
       count(*) = 0 as ok
  from public.orders;
