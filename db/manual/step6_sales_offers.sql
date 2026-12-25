-- =====================================================================
--  TIMED SALES + OFFERS
--
--  1. products.sale_ends_at   -> optional countdown on a sale
--  2. public.offers           -> Buy 2 Get 1 Free / % off / EGP off
--  3. orders.applied_offer    -> which offer was used, kept for your records
--
--  Paste the whole thing into the Supabase SQL editor and press RUN.
--  Safe to run more than once.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Sale countdown. Leave it empty for a sale with no end time.
-- ---------------------------------------------------------------------
alter table public.products
  add column if not exists sale_ends_at timestamptz;

create index if not exists products_sale_ends_at_idx
  on public.products (sale_ends_at);

-- Which offer was used on an order, so you can see the effect later.
alter table public.orders
  add column if not exists applied_offer jsonb;

-- ---------------------------------------------------------------------
-- 2. The offers table
--    kind = 'bogo'    -> buy_qty, then get_qty of them free
--    kind = 'percent' -> discount_percent off the normal price
--    kind = 'fixed'   -> discount_amount off the qualifying items
-- ---------------------------------------------------------------------
create table if not exists public.offers (
  id               uuid primary key default gen_random_uuid(),
  name             text        not null,
  category         text        not null,
  kind             text        not null default 'bogo',
  -- Which sleeve length this covers. 'any' means both.
  sleeve           text        not null default 'any',
  buy_qty          integer,
  get_qty          integer,
  discount_percent numeric,
  discount_amount  numeric,
  starts_at        timestamptz,
  ends_at          timestamptz,
  is_active        boolean     not null default true,
  usage_limit      integer,
  used_count       integer     not null default 0,
  created_at       timestamptz not null default now(),
  constraint offers_kind_check
    check (kind in ('bogo', 'percent', 'fixed')),
  constraint offers_sleeve_check
    check (sleeve in ('any', 'short', 'long')),
  -- A buy/get offer must say what to buy and what is free.
  constraint offers_bogo_check
    check (kind <> 'bogo'    or (buy_qty > 0 and get_qty > 0)),
  constraint offers_percent_check
    check (kind <> 'percent' or (discount_percent > 0 and discount_percent <= 100)),
  constraint offers_fixed_check
    check (kind <> 'fixed'   or discount_amount > 0),
  -- The window has to make sense.
  constraint offers_dates_check
    check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create index if not exists offers_live_idx
  on public.offers (is_active, starts_at, ends_at);

-- In case this is re-run against a table made by an earlier version of this
-- script that had no sleeve column.
alter table public.offers
  add column if not exists sleeve text not null default 'any';

-- An offer has to match on the sleeve as well as the category, so a
-- "long sleeves only" offer can never be redeemed against a short-sleeve piece.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'offers_sleeve_check'
  ) then
    alter table public.offers
      add constraint offers_sleeve_check
      check (sleeve in ('any', 'short', 'long'));
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Permissions
--    Anyone may READ a running offer, because the storefront has to show
--    it. Only a signed-in admin may create, change or delete one.
-- ---------------------------------------------------------------------
alter table public.offers enable row level security;

drop policy if exists "Public Read Offers"   on public.offers;
drop policy if exists "Admin Create Offers" on public.offers;
drop policy if exists "Admin Update Offers" on public.offers;
drop policy if exists "Admin Delete Offers" on public.offers;

-- Visitors only ever see the offers that are actually running.
create policy "Public Read Offers" on public.offers
  for select to anon
  using (is_active);

-- A signed-in admin sees everything, including the paused ones, so the
-- admin panel can list and switch them back on.
create policy "Admin Read Offers" on public.offers
  for select to authenticated
  using (true);

create policy "Admin Create Offers" on public.offers
  for insert to authenticated
  with check (true);

create policy "Admin Update Offers" on public.offers
  for update to authenticated
  using (true) with check (true);

create policy "Admin Delete Offers" on public.offers
  for delete to authenticated
  using (true);

grant usage on schema public to anon, authenticated;
grant select on public.offers            to anon, authenticated;
grant insert, update, delete on public.offers to authenticated;

-- =====================================================================
-- 4. Pricing, decided by the database
--    An expired sale price is ignored, so yesterday's discount cannot be
--    used by editing an order from the browser.
-- =====================================================================
create or replace function public.gp_sale_price(p_product_id text)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when pp.sale_price is null or pp.sale_price <= 0 then pp.price
           when pp.sale_ends_at is not null and pp.sale_ends_at <= now() then pp.price
           else pp.sale_price
         end
    from public.products pp
   where pp.id::text = p_product_id;
$$;

grant execute on function public.gp_sale_price(text) to anon, authenticated;

-- The one place that decides what an offer is worth. The storefront calls
-- the same rules from the browser, so a customer editing their own order
-- gets the same number the checkout showed them.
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
  of_kind    text;
  of_cat     text;
  of_sleeve  text;
  of_buy     integer;
  of_get     integer;
  of_pct     numeric;
  of_amount  numeric;
  v_rows     jsonb := '[]'::jsonb;
  v_row      jsonb;
  v_qty      integer := 0;
  v_total    numeric := 0;
  v_savings  numeric := 0;
  v_free     integer := 0;
  v_free_units jsonb := '{}'::jsonb;
  v_remaining integer;
  v_take     integer;
  v_after    numeric;
begin
  if p_offer_id is null or p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    return jsonb_build_object('savings', 0, 'free_units', '{}'::jsonb);
  end if;

  select o.kind, o.category, o.sleeve, o.buy_qty, o.get_qty, o.discount_percent, o.discount_amount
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

  of_sleeve := coalesce(of_sleeve, 'any');

  -- Only pieces in this offer's category AND sleeve, priced by the database.
  -- The sleeve comes from the product tag, which is the same source the size
  -- picker uses, so the offer can never disagree with the sizes the customer
  -- was shown. A product with no sleeve tag counts as short.
  --
  -- This matches the storefront's rule exactly: a piece is long-sleeve if any
  -- of its tags contains "long", ignoring case. Using the same test on both
  -- sides is what stops the checkout total and the saved order from ever
  -- disagreeing about what the offer covered.
  for v_row in
    select jsonb_build_object(
             'id',  it->>'product_id',
             'unit', public.gp_sale_price(it->>'product_id'),
             'reg',  p.price,
             'qty',  coalesce(it->>'quantity', it->>'qty')::numeric
           )
      from jsonb_array_elements(p_items) it
      join public.products p on p.id::text = it->>'product_id'
     where (of_cat = 'all' or p.category = of_cat)
       and coalesce(it->>'quantity', it->>'qty') ~ '^[0-9]+$'
       and case when of_sleeve = 'any' then true
                when of_sleeve = 'long'
                  then exists (
                    select 1
                      from jsonb_array_elements_text(coalesce(p.tags, '[]'::jsonb)) t
                     where lower(t) like '%long%'
                  )
                else not exists (
                    select 1
                      from jsonb_array_elements_text(coalesce(p.tags, '[]'::jsonb)) t
                     where lower(t) like '%long%'
                  )
            end
  loop
    v_rows  := v_rows || jsonb_build_array(v_row);
    v_qty   := v_qty + (v_row->>'qty')::integer;
    v_total := v_total + (v_row->>'unit')::numeric * (v_row->>'qty')::integer;
  end loop;

  if v_qty = 0 then
    return jsonb_build_object('savings', 0, 'free_units', '{}'::jsonb);
  end if;

  -- Buy N get M free. A group is buy + get pieces, so "buy 2 get 1" needs
  -- three in the basket. The cheapest qualifying pieces are the free ones.
  if of_kind = 'bogo' then
    of_buy := greatest(coalesce(of_buy, 2), 1);
    of_get := greatest(coalesce(of_get, 1), 1);
    v_free := (v_qty / (of_buy + of_get)) * of_get;

    if v_free > 0 then
      v_remaining := v_free;
      for v_row in
        select * from jsonb_array_elements(v_rows) r order by (r->>'unit')::numeric asc
      loop
        exit when v_remaining <= 0;
        v_take := least((v_row->>'qty')::integer, v_remaining);
        v_free_units := jsonb_set(
          v_free_units, array[v_row->>'id'],
          to_jsonb(coalesce((v_free_units->>(v_row->>'id'))::integer, 0) + v_take));
        v_savings  := v_savings + v_take * (v_row->>'unit')::numeric;
        v_remaining := v_remaining - v_take;
      end loop;
    end if;

  -- Percentage off the normal price, but never worse than a sale the
  -- customer already qualifies for.
  elsif of_kind = 'percent' then
    of_pct := coalesce(of_pct, 0);
    if of_pct > 0 then
      for v_row in select * from jsonb_array_elements(v_rows) r loop
        v_after := least(
          (v_row->>'unit')::numeric,
          (v_row->>'reg')::numeric * (1 - of_pct / 100.0)
        );
        v_savings := v_savings
          + greatest(0, (v_row->>'unit')::numeric - greatest(0, v_after))
          * (v_row->>'qty')::integer;
      end loop;
    end if;

  -- A fixed amount off, never more than the qualifying basket is worth.
  elsif of_kind = 'fixed' then
    of_amount := coalesce(of_amount, 0);
    v_savings := least(of_amount, v_total);
  end if;

  return jsonb_build_object(
    'savings',    round(greatest(v_savings, 0), 2),
    'free_units', coalesce(v_free_units, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.gp_offer_savings(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Point the order-edit function at both of them, so editing your own
--    order never quietly drops a discount or raises the total.
-- ---------------------------------------------------------------------
create or replace function public.gp_customer_update_order(
  p_order_id text,
  p_phone    text,
  p_token    text,
  p_patch    jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o            public.orders%rowtype;
  v_gov        text;
  v_area       text;
  v_items      jsonb;
  v_out        jsonb := '[]'::jsonb;
  v_item       jsonb;
  v_price      numeric;
  v_qty_txt    text;
  v_qty        numeric;
  v_total      numeric := 0;
  v_savings    numeric := 0;
  v_free_units jsonb := '{}'::jsonb;
  v_offer      jsonb;
  v_free       integer;
  v_touched    boolean := false;
begin
  if public.gp_customer_authed(p_phone, p_token) is not true then
    raise exception 'gp:not_signed_in';
  end if;
  if p_patch is null then
    raise exception 'gp:bad_request';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'gp:no_such_order';
  end if;
  if public.gp_phone_match(o.customer_phone, p_phone) is not true then
    raise exception 'gp:not_your_order';
  end if;
  if o.status in ('delivered', 'cancelled') then
    raise exception 'gp:order_locked';
  end if;
  if o.created_at is null or o.created_at < now() - interval '24 hours' then
    raise exception 'gp:window_closed';
  end if;

  if p_patch ? 'items' then
    v_items := p_patch->'items';
    if jsonb_typeof(v_items) is distinct from 'array' or jsonb_array_length(v_items) = 0 then
      raise exception 'gp:empty_items';
    end if;

    -- Validate everything first, so a bad request changes nothing.
    for v_item in select value from jsonb_array_elements(v_items)
    loop
      v_qty_txt := nullif(v_item->>'quantity', '');
      if v_qty_txt is null or v_qty_txt !~ '^[0-9]+$' then
        raise exception 'gp:bad_quantity';
      end if;
      v_qty := v_qty_txt::numeric;
      if v_qty < 1 then
        raise exception 'gp:bad_quantity';
      end if;
      if nullif(v_item->>'product_id', '') is null then
        raise exception 'gp:unknown_product';
      end if;
      if public.gp_sale_price(v_item->>'product_id') is null then
        raise exception 'gp:unknown_product';
      end if;
    end loop;

    -- Re-apply the offer the order was placed with. If it has ended or no
    -- longer fits, it simply stops applying instead of going negative.
    v_offer := public.gp_offer_savings(o.applied_offer->>'id', v_items);
    v_savings    := coalesce((v_offer->>'savings')::numeric, 0);
    v_free_units := coalesce(v_offer->'free_units', '{}'::jsonb);

    for v_item in select value from jsonb_array_elements(v_items)
    loop
      v_price := public.gp_sale_price(v_item->>'product_id');
      v_qty   := (v_item->>'quantity')::numeric;
      v_free  := least(coalesce((v_free_units->>(v_item->>'product_id'))::integer, 0), v_qty::integer);

      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id',             coalesce(v_item->'id', to_jsonb(v_item->>'product_id')),
        'product_id',     v_item->>'product_id',
        'name',           v_item->>'name',
        'price',          v_price,
        'quantity',       v_qty,
        'free_quantity',  v_free,
        'image',          v_item->'image',
        'selected_size',  v_item->'selected_size',
        'selected_color', v_item->'selected_color',
        'design_name',    v_item->'design_name',
        'design_image',   v_item->'design_image'
      ));

      v_total   := v_total + v_price * v_qty;
      v_touched := true;
    end loop;

    v_total := greatest(0, v_total - v_savings);
  end if;

  v_gov  := coalesce(p_patch->>'shipping_governorate', o.shipping_governorate);
  v_area := coalesce(p_patch->>'shipping_area',       o.shipping_area);

  update public.orders set
        customer_phone          = coalesce(p_patch->>'customer_phone',          o.customer_phone),
        shipping_address        = coalesce(p_patch->>'shipping_address',        o.shipping_address),
        shipping_street         = coalesce(p_patch->>'shipping_street',         o.shipping_street),
        shipping_building       = coalesce(p_patch->>'shipping_building',       o.shipping_building),
        shipping_floor          = coalesce(p_patch->>'shipping_floor',          o.shipping_floor),
        shipping_landmark       = coalesce(p_patch->>'shipping_landmark',       o.shipping_landmark),
        shipping_governorate    = v_gov,
        shipping_governorate_id = coalesce(p_patch->>'shipping_governorate_id', o.shipping_governorate_id),
        shipping_center         = coalesce(p_patch->>'shipping_center',         o.shipping_center),
        shipping_center_id      = coalesce(p_patch->>'shipping_center_id',      o.shipping_center_id),
        shipping_area           = v_area,
        shipping_area_id        = coalesce(p_patch->>'shipping_area_id',        o.shipping_area_id),
        shipping_city           = v_gov,
        shipping_district       = v_area,
        items                   = case when v_touched then v_out else o.items end,
        total                   = case when v_touched then round(v_total, 2) else o.total end,
        applied_offer           = case
                                   when v_touched and v_savings > 0 then o.applied_offer
                                   when v_touched then null
                                   else o.applied_offer
                                 end
   where id = p_order_id
   returning * into o;

  return to_jsonb(o);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Proof it worked. sale_ends_at = 1, applied_offer = 1, offers = 1.
-- ---------------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'products'
      and column_name = 'sale_ends_at')                    as sale_ends_at,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'orders'
      and column_name = 'applied_offer')                    as applied_offer,
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'offers') as offers;

       and case when of_sleeve = 'any' then true
                when of_sleeve = 'long'
                  then exists (
                    select 1
                      from jsonb_array_elements_text(coalesce(p.tags, '[]'::jsonb)) t
                     where lower(t) like '%long%'
                  )
                else not exists (
                    select 1
                      from jsonb_array_elements_text(coalesce(p.tags, '[]'::jsonb)) t
                     where lower(t) like '%long%'
                  )
            end
  loop
    v_rows  := v_rows || jsonb_build_array(v_row);
    v_qty   := v_qty + (v_row->>'qty')::integer;
    v_total := v_total + (v_row->>'unit')::numeric * (v_row->>'qty')::integer;
  end loop;

  if v_qty = 0 then
    return jsonb_build_object('savings', 0, 'free_units', '{}'::jsonb);
  end if;

  -- Buy N get M free. A group is buy + get pieces, so "buy 2 get 1" needs
  -- three in the basket. The cheapest qualifying pieces are the free ones.
  if of_kind = 'bogo' then
    of_buy := greatest(coalesce(of_buy, 2), 1);
    of_get := greatest(coalesce(of_get, 1), 1);
    v_free := (v_qty / (of_buy + of_get)) * of_get;

    if v_free > 0 then
      v_remaining := v_free;
      for v_row in
        select * from jsonb_array_elements(v_rows) r order by (r->>'unit')::numeric asc
      loop
        exit when v_remaining <= 0;
        v_take := least((v_row->>'qty')::integer, v_remaining);
        v_free_units := jsonb_set(
          v_free_units, array[v_row->>'id'],
          to_jsonb(coalesce((v_free_units->>(v_row->>'id'))::integer, 0) + v_take));
        v_savings  := v_savings + v_take * (v_row->>'unit')::numeric;
        v_remaining := v_remaining - v_take;
      end loop;
    end if;

  -- Percentage off the normal price, but never worse than a sale the
  -- customer already qualifies for.
  elsif of_kind = 'percent' then
    of_pct := coalesce(of_pct, 0);
    if of_pct > 0 then
      for v_row in select * from jsonb_array_elements(v_rows) r loop
        v_after := least(
          (v_row->>'unit')::numeric,
          (v_row->>'reg')::numeric * (1 - of_pct / 100.0)
        );
        v_savings := v_savings
          + greatest(0, (v_row->>'unit')::numeric - greatest(0, v_after))
          * (v_row->>'qty')::integer;
      end loop;
    end if;

  -- A fixed amount off, never more than the qualifying basket is worth.
  elsif of_kind = 'fixed' then
    of_amount := coalesce(of_amount, 0);
    v_savings := least(of_amount, v_total);
  end if;

  return jsonb_build_object(
    'savings',    round(greatest(v_savings, 0), 2),
    'free_units', coalesce(v_free_units, '{}'::jsonb)
  );
end;
$$;

grant execute on function public.gp_offer_savings(text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Point the order-edit function at both of them, so editing your own
--    order never quietly drops a discount or raises the total.
-- ---------------------------------------------------------------------
create or replace function public.gp_customer_update_order(
  p_order_id text,
  p_phone    text,
  p_token    text,
  p_patch    jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o            public.orders%rowtype;
  v_gov        text;
  v_area       text;
  v_items      jsonb;
  v_out        jsonb := '[]'::jsonb;
  v_item       jsonb;
  v_price      numeric;
  v_qty_txt    text;
  v_qty        numeric;
  v_total      numeric := 0;
  v_savings    numeric := 0;
  v_free_units jsonb := '{}'::jsonb;
  v_offer      jsonb;
  v_free       integer;
  v_touched    boolean := false;
begin
  if public.gp_customer_authed(p_phone, p_token) is not true then
    raise exception 'gp:not_signed_in';
  end if;
  if p_patch is null then
    raise exception 'gp:bad_request';
  end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'gp:no_such_order';
  end if;
  if public.gp_phone_match(o.customer_phone, p_phone) is not true then
    raise exception 'gp:not_your_order';
  end if;
  if o.status in ('delivered', 'cancelled') then
    raise exception 'gp:order_locked';
  end if;
  if o.created_at is null or o.created_at < now() - interval '24 hours' then
    raise exception 'gp:window_closed';
  end if;

  if p_patch ? 'items' then
    v_items := p_patch->'items';
    if jsonb_typeof(v_items) is distinct from 'array' or jsonb_array_length(v_items) = 0 then
      raise exception 'gp:empty_items';
    end if;

    -- Validate everything first, so a bad request changes nothing.
    for v_item in select value from jsonb_array_elements(v_items)
    loop
      v_qty_txt := nullif(v_item->>'quantity', '');
      if v_qty_txt is null or v_qty_txt !~ '^[0-9]+$' then
        raise exception 'gp:bad_quantity';
      end if;
      v_qty := v_qty_txt::numeric;
      if v_qty < 1 then
        raise exception 'gp:bad_quantity';
      end if;
      if nullif(v_item->>'product_id', '') is null then
        raise exception 'gp:unknown_product';
      end if;
      if public.gp_sale_price(v_item->>'product_id') is null then
        raise exception 'gp:unknown_product';
      end if;
    end loop;

    -- Re-apply the offer the order was placed with. If it has ended or no
    -- longer fits, it simply stops applying instead of going negative.
    v_offer := public.gp_offer_savings(o.applied_offer->>'id', v_items);
    v_savings    := coalesce((v_offer->>'savings')::numeric, 0);
    v_free_units := coalesce(v_offer->'free_units', '{}'::jsonb);

    for v_item in select value from jsonb_array_elements(v_items)
    loop
      v_price := public.gp_sale_price(v_item->>'product_id');
      v_qty   := (v_item->>'quantity')::numeric;
      v_free  := least(coalesce((v_free_units->>(v_item->>'product_id'))::integer, 0), v_qty::integer);

      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id',             coalesce(v_item->'id', to_jsonb(v_item->>'product_id')),
        'product_id',     v_item->>'product_id',
        'name',           v_item->>'name',
        'price',          v_price,
        'quantity',       v_qty,
        'free_quantity',  v_free,
        'image',          v_item->'image',
        'selected_size',  v_item->'selected_size',
        'selected_color', v_item->'selected_color',
        'design_name',    v_item->'design_name',
        'design_image',   v_item->'design_image'
      ));

      v_total   := v_total + v_price * v_qty;
      v_touched := true;
    end loop;

    v_total := greatest(0, v_total - v_savings);
  end if;

  v_gov  := coalesce(p_patch->>'shipping_governorate', o.shipping_governorate);
  v_area := coalesce(p_patch->>'shipping_area',       o.shipping_area);

  update public.orders set
        customer_phone          = coalesce(p_patch->>'customer_phone',          o.customer_phone),
        shipping_address        = coalesce(p_patch->>'shipping_address',        o.shipping_address),
        shipping_street         = coalesce(p_patch->>'shipping_street',         o.shipping_street),
        shipping_building       = coalesce(p_patch->>'shipping_building',       o.shipping_building),
        shipping_floor          = coalesce(p_patch->>'shipping_floor',          o.shipping_floor),
        shipping_landmark       = coalesce(p_patch->>'shipping_landmark',       o.shipping_landmark),
        shipping_governorate    = v_gov,
        shipping_governorate_id = coalesce(p_patch->>'shipping_governorate_id', o.shipping_governorate_id),
        shipping_center         = coalesce(p_patch->>'shipping_center',         o.shipping_center),
        shipping_center_id      = coalesce(p_patch->>'shipping_center_id',      o.shipping_center_id),
        shipping_area           = v_area,
        shipping_area_id        = coalesce(p_patch->>'shipping_area_id',        o.shipping_area_id),
        shipping_city           = v_gov,
        shipping_district       = v_area,
        items                   = case when v_touched then v_out else o.items end,
        total                   = case when v_touched then round(v_total, 2) else o.total end,
        applied_offer           = case
                                   when v_touched and v_savings > 0 then o.applied_offer
                                   when v_touched then null
                                   else o.applied_offer
                                 end
   where id = p_order_id
   returning * into o;

  return to_jsonb(o);
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Proof it worked. sale_ends_at = 1, applied_offer = 1, offers = 1.
-- ---------------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'products'
      and column_name = 'sale_ends_at')                    as sale_ends_at,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'orders'
      and column_name = 'applied_offer')                    as applied_offer,
  (select count(*) from information_schema.tables
    where table_schema = 'public' and table_name = 'offers') as offers;
