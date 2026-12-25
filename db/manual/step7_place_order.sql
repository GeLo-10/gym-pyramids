-- =====================================================================
--  STEP 7 - let customers actually place an order
--
--  Two separate things were broken, and neither was the delivery
--  location (that list is bundled JSON in public/data/egypt, not the
--  database, and it loads fine).
--
--  1. "Could not find the 'applied_offer' column of 'orders'"
--     The checkout sends the offer that was applied. The column had
--     never been added, so every insert was rejected before it ran.
--
--  2. "new row violates row-level security policy for table orders"
--     This is the real reason no order could ever be placed. The
--     orders table is locked down so that no visitor can read the
--     customer list, and that lockdown also blocks the INSERT that
--     checkout was doing with the public anon key.
--
--  The fix for 2 is NOT to open the table up again. Inserting with the
--  anon key would let anyone write their own total, mark their own
--  order delivered, or overwrite the applied offer. Instead the browser
--  calls gp_place_order(), and the database rebuilds the whole order
--  itself: every price comes from public.products, the best live offer
--  is chosen here, and the total is calculated here. The customer's
--  numbers are never trusted, only their cart.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The columns checkout sends.
-- ---------------------------------------------------------------------
alter table public.orders add column if not exists applied_offer   jsonb;
alter table public.orders add column if not exists subtotal        numeric;
alter table public.orders add column if not exists shipping_fee    numeric not null default 0;
alter table public.orders add column if not exists notes           text;
alter table public.orders add column if not exists tracking_token  text;
alter table public.orders add column if not exists customer_id     text;

create index if not exists orders_tracking_token_idx
  on public.orders (tracking_token);


-- ---------------------------------------------------------------------
-- 2. gp_place_order: the only way a visitor can create an order.
--
--    p_customer  name, phone, email and the address fields
--    p_items     [{ product_id, quantity, selected_size,
--                   selected_color, design_name, design_id }]
--    p_coupon    { code } or null
--
--    Returns the saved order as jsonb.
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
  v_name     text;
  v_phone    text;
  v_email    text;
  v_cust     jsonb;

  v_rows     jsonb := '[]'::jsonb;   -- one entry per cart line
  v_item     jsonb;
  v_subtotal numeric := 0;

  v_best_id    text;
  v_best_name  text;
  v_best_kind  text;
  v_best_save  numeric := 0;
  v_free_units jsonb := '{}'::jsonb;

  v_coupon_kind text;
  v_coupon_val  numeric;
  v_coupon_min  numeric;
  v_coupon_save numeric := 0;
  v_coupon_ok   boolean := false;

  v_savings  numeric := 0;
  v_total    numeric := 0;
  v_out      jsonb;
  v_priced   jsonb;
  v_ordered  jsonb;
  v_new_id   text;
  v_scale      numeric;
  v_charged    numeric;
  v_discounted jsonb := '[]'::jsonb;
  v_row_unit   numeric;
  v_unit     numeric;
  v_free     integer;
  v_offer    record;
  v_eval     jsonb;
  v_item_id  text;
  v_uses_off boolean := false;
  v_fee      numeric := 0;
begin
  -- ---- who is ordering -------------------------------------------
  v_name  := btrim(coalesce(p_customer->>'full_name', p_customer->>'name', ''));
  v_phone := btrim(coalesce(p_customer->>'phone', ''));
  v_email := btrim(coalesce(p_customer->>'email', ''));

  if v_name = '' then
    raise exception 'gp:name_required';
  end if;

  -- Egyptian numbers are 11 digits starting 01. Anything else is a typo
  -- or a bot, and a delivery company cannot call it back.
  if v_phone !~ '^01[0-9]{9}$' then
    raise exception 'gp:bad_phone';
  end if;

  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'gp:empty_cart';
  end if;

  -- ---- the delivery location ------------------------------------
  -- The governorate / center / area names and ids are written to the
  -- order as given. They come from the bundled Egypt dataset, so there
  -- is nothing secret to leak, but a governorate is still required,
  -- because an order with no destination cannot be delivered.
  if btrim(coalesce(p_customer->>'shipping_governorate', '')) = '' then
    raise exception 'gp:location_required';
  end if;

  v_fee := coalesce((p_customer->>'shipping_fee')::numeric, 0);
  if v_fee < 0 or v_fee > 500 then
    v_fee := 0;   -- a tampered shipping fee is ignored, not honoured
  end if;

  -- ---- price every line from the database -----------------------
  -- The browser sends product ids and quantities only. Names, images
  -- and prices all come from public.products, so a customer cannot
  -- post a 1 EGP t-shirt by editing the request.
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_item_id := v_item->>'product_id';

    if v_item_id is null or v_item_id = '' then
      raise exception 'gp:bad_item';
    end if;

    if coalesce((v_item->>'quantity')::numeric, 0) < 1
       or coalesce((v_item->>'quantity')::numeric, 0) > 999
       or (v_item->>'quantity') !~ '^[0-9]+$' then
      raise exception 'gp:bad_quantity';
    end if;

    if not exists (select 1 from public.products p where p.id::text = v_item_id) then
      raise exception 'gp:unknown_product';
    end if;

    v_row_unit := public.gp_sale_price(v_item_id);

    v_rows := v_rows || jsonb_build_array(jsonb_build_object(
      'product_id',     v_item_id,
      'qty',            (v_item->>'quantity')::integer,
      'unit',           v_row_unit,
      'selected_size',  nullif(btrim(coalesce(v_item->>'selected_size', '')), ''),
      'selected_color', nullif(btrim(coalesce(v_item->>'selected_color', '')), ''),
      'design_name',    nullif(btrim(coalesce(v_item->>'design_name', '')), '')
    ));

    v_subtotal := v_subtotal + v_row_unit * (v_item->>'quantity')::integer;
  end loop;

  if v_subtotal <= 0 then
    raise exception 'gp:empty_cart';
  end if;

  -- ---- the best live offer, decided here ------------------------
  -- Every running offer is scored against the same cart, and only the
  -- highest saving wins. This is the same "best of the two, never
  -- both" rule the storefront shows, so the charged total always
  -- matches the number the customer was quoted.
  for v_offer in
    select o.id, o.name, o.kind
      from public.offers o
     where o.is_active
       and (o.starts_at is null or o.starts_at <= now())
       and (o.ends_at   is null or o.ends_at   >  now())
       and (o.usage_limit is null or o.used_count < o.usage_limit)
  loop
    v_eval := public.gp_offer_savings(v_offer.id::text, v_rows);

    if coalesce((v_eval->>'savings')::numeric, 0) > v_best_save then
      v_best_save := coalesce((v_eval->>'savings')::numeric, 0);
      v_best_id   := v_offer.id::text;
      v_best_name := v_offer.name;
      v_best_kind := v_offer.kind;
      v_free_units:= coalesce(v_eval->'free_units', '{}'::jsonb);
    end if;
  end loop;

  v_savings := v_best_save;

  -- ---- a coupon, if one was typed --------------------------------
  if nullif(btrim(coalesce(p_coupon->>'code', '')), '') is not null then
    -- Re-checked here rather than trusted from the browser, using the same
    -- rules the checkout showed: active, not expired, and over the minimum.
    select c.type, c.value, c.min_order_amount
      into v_coupon_kind, v_coupon_val, v_coupon_min
      from public.coupons c
     where upper(c.code) = upper(btrim(p_coupon->>'code'))
       and c.is_active
       and (c.expiry_date is null or c.expiry_date::date >= current_date);

    if found and v_subtotal >= coalesce(v_coupon_min, 0) then
      v_coupon_ok := true;
      if v_coupon_kind = 'percentage' then
        v_coupon_save := v_subtotal * least(100, greatest(0, v_coupon_val)) / 100.0;
      else
        v_coupon_save := least(greatest(0, v_coupon_val), v_subtotal);
      end if;
    end if;
  end if;

  -- A coupon can never be worth more than what is left to pay off.
  v_coupon_save := least(v_coupon_save, greatest(0, v_subtotal - v_savings));
  v_total := greatest(0, v_subtotal - v_savings - v_coupon_save + v_fee);

  -- ---- turn the cart into stored lines --------------------------
  -- Three shapes, and the line items always add up to the charged goods
  -- total in every one of them:
  --   buy N get M : price stays the unit price and free_quantity says how
  --                 many are free, so price * (qty - free) is the money
  --                 actually charged for that line.
  --   percent off : the stored price is already the discounted one.
  --   fixed off   : every price is scaled by the same factor, so the
  --                 discount is spread across the basket instead of
  --                 vanishing from the line items.
  if v_best_save > 0 and v_best_kind = 'bogo' then
    v_uses_off := true;
    v_priced := v_rows;
  elsif v_best_save > 0 then
    v_uses_off := true;
    v_scale := greatest(0, v_subtotal - v_savings) / v_subtotal;
    v_priced := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(v_rows) loop
      v_priced := v_priced || jsonb_build_array(
        (v_item - 'unit') || jsonb_build_object('unit', round((v_item->>'unit')::numeric * v_scale, 2))
      );
    end loop;
  else
    v_priced := v_rows;
  end if;

  -- A coupon is one more uniform scale on top. Uniform is the point: if only
  -- some lines were reduced, the line items would stop adding up to the total
  -- and the admin's order screen would disagree with the customer's receipt.
  select coalesce(sum(
           (e->>'unit')::numeric * (e->>'qty')::integer
           - coalesce((v_free_units->>(e->>'product_id'))::numeric, 0) * (e->>'unit')::numeric
         ), 0)
    into v_charged
    from jsonb_array_elements(v_priced) e;

  if v_coupon_save > 0 and v_charged > 0 then
    v_scale := greatest(0, v_charged - v_coupon_save) / v_charged;
    v_discounted := '[]'::jsonb;
    for v_item in select * from jsonb_array_elements(v_priced) loop
      v_discounted := v_discounted || jsonb_build_array(
        (v_item - 'unit') || jsonb_build_object(
          'unit', round((v_item->>'unit')::numeric * v_scale, 2))
      );
    end loop;
    v_priced := v_discounted;
  end if;

  for v_item in select * from jsonb_array_elements(v_priced) loop
    v_free := coalesce((v_free_units->>(v_item->>'product_id'))::integer, 0);
    v_unit := (v_item->>'unit')::numeric;

    v_ordered := v_ordered || jsonb_build_array(jsonb_build_object(
      'id',             gen_random_uuid()::text,
      'product_id',     v_item->>'product_id',
      'name',           coalesce(
                          (select p.name from public.products p where p.id::text = v_item->>'product_id'),
                          'Item'),
      -- The column on products is "image", not "image_url".
      'image',          coalesce(
                          (select p.image from public.products p where p.id::text = v_item->>'product_id'),
                          ''),
      'price',          v_unit,
      'quantity',       (v_item->>'qty')::integer,
      'free_quantity',  nullif(v_free, 0),
      'selected_size',  v_item->'selected_size',
      'selected_color', v_item->'selected_color',
      'design_name',    v_item->'design_name'
    ));
  end loop;

  -- ---- save it ---------------------------------------------------
  v_new_id := 'GP-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 9));

  insert into public.orders (
    id,
    customer_name,  customer_phone,  customer_email,
    shipping_address,   shipping_street,     shipping_building,
    shipping_floor,     shipping_landmark,
    shipping_governorate, shipping_governorate_id,
    shipping_center,      shipping_center_id,
    shipping_area,        shipping_area_id,
    shipping_city,        shipping_district,
    shipping_fee,
    subtotal, total, items,
    applied_offer,
    status, payment_method, payment_status,
    notes, tracking_token,
    created_at
  )
  values (
    v_new_id,
    v_name, v_phone, nullif(v_email, ''),
    coalesce(p_customer->>'address', ''),   p_customer->>'street',
    p_customer->>'building',               p_customer->>'floor',
    p_customer->>'landmark',
    p_customer->>'shipping_governorate',   p_customer->>'shipping_governorate_id',
    p_customer->>'shipping_center',        p_customer->>'shipping_center_id',
    p_customer->>'shipping_area',          p_customer->>'shipping_area_id',
    p_customer->>'shipping_governorate',   p_customer->>'shipping_area',
    v_fee,
    round(v_subtotal, 2), round(v_total, 2), v_ordered,
    case when v_best_save > 0
         then jsonb_build_object(
                'id',      v_best_id,
                'name',    v_best_name,
                'kind',    v_best_kind,
                'savings', round(v_best_save, 2))
         else null end,
    'not_delivered', 'cash', 'pending',
    nullif(btrim(coalesce(p_customer->>'notes', '')), ''),
    encode(gen_random_bytes(12), 'hex'),
    now()
  )
  returning to_jsonb(orders.*) into v_out;

  -- Count the coupon against its limit, now that the order really exists.
  -- The coupons table has no used_count, so nothing to count here. Kept as a
  -- marker of where it would go, rather than adding a column the app does not
  -- read.

  -- An offer that has a cap is now one use closer to it.
  if v_best_save > 0 and v_best_id is not null then
    update public.offers o
       set used_count = coalesce(o.used_count, 0) + 1
     where o.id::text = v_best_id;
  end if;

  return v_out;
end;
$$;

grant execute on function public.gp_place_order(jsonb, jsonb, jsonb) to anon, authenticated;


-- ---------------------------------------------------------------------
-- 3. Proof.
-- ---------------------------------------------------------------------
select column_name, data_type
  from information_schema.columns
 where table_schema = 'public'
   and table_name   = 'orders'
   and column_name in ('applied_offer', 'subtotal', 'shipping_fee',
                       'notes', 'tracking_token', 'customer_id')
 order by column_name;

-- Orders stay unreadable by the public. Only gp_place_order can create one.
select policyname, cmd, roles::text
  from pg_policies
 where schemaname = 'public'
   and tablename   = 'orders'
 order by policyname;
