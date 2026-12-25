-- =====================================================================
--  STEP 5 - order tracking: read, edit, cancel
--
--  Every function re-checks the phone + token, and the edit/cancel ones
--  also re-check ownership, the order status and the 24 hour window on the
--  SERVER. The browser's check was only cosmetic.
--
--  PRICING: gp_customer_update_order NEVER trusts a price sent by the
--  browser. It looks the real price up in public.products and rebuilds the
--  total itself, so a customer cannot lower what they are charged by
--  editing JSON in devtools.
-- =====================================================================

-- MY ORDERS (order tracking). Newest first.
create or replace function public.gp_customer_my_orders(
  p_phone text,
  p_token text
)
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- "is not true" rather than "not ...", because a NULL result (an order with
  -- no phone on file, say) would otherwise slip through the guard.
  if public.gp_customer_authed(p_phone, p_token) is not true then
    raise exception 'gp:not_signed_in';
  end if;

  return query
    select to_jsonb(o)
      from public.orders o
     where o.customer_phone is not null
       and public.gp_phone_match(o.customer_phone, p_phone)
     order by o.created_at desc;
end;
$$;


-- EDIT THE ORDER: delivery address and/or the items on it.
--
-- Address fields come from the allowlist below. Items may be added, removed
-- or re-quantitied, but every price and the total are recalculated by the
-- database from public.products.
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
  o         public.orders%rowtype;
  v_gov     text;
  v_area    text;
  v_items   jsonb;
  v_out     jsonb := '[]'::jsonb;
  v_item    jsonb;
  v_price   numeric;
  v_qty_txt text;
  v_qty     numeric;
  v_total   numeric := 0;
  v_touched boolean := false;
begin
  if public.gp_customer_authed(p_phone, p_token) is not true then
    raise exception 'gp:not_signed_in';
  end if;

  if p_patch is null then
    raise exception 'gp:bad_request';
  end if;

  select * into o
    from public.orders
   where id = p_order_id
     for update;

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

  -- --- items: rebuild from the products table, never from the client -----
  if p_patch ? 'items' then
    v_items := p_patch->'items';

    if jsonb_typeof(v_items) is distinct from 'array' or jsonb_array_length(v_items) = 0 then
      raise exception 'gp:empty_items';
    end if;

    for v_item in select value from jsonb_array_elements(v_items)
    loop
      -- Validate as text first: the !~ operator does not exist for numeric.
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

      -- The one and only place a price is decided.
      select case when coalesce(pp.sale_price, 0) > 0 then pp.sale_price else pp.price end
        into v_price
        from public.products pp
       where pp.id::text = v_item->>'product_id';

      if v_price is null then
        raise exception 'gp:unknown_product';
      end if;

      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'id',             coalesce(v_item->'id', to_jsonb(v_item->>'product_id')),
        'product_id',     v_item->>'product_id',
        'name',           v_item->>'name',
        'price',          v_price,
        'quantity',       v_qty,
        'image',          v_item->'image',
        'selected_size',  v_item->'selected_size',
        'selected_color', v_item->'selected_color',
        'design_name',    v_item->'design_name',
        'design_image',   v_item->'design_image'
      ));

      v_total   := v_total + v_price * v_qty;
      v_touched := true;
    end loop;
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
        -- Only overwritten when the patch actually carried an item list.
        items                   = case when v_touched then v_out else o.items end,
        total                   = case when v_touched then round(v_total, 2) else o.total end
   where id = p_order_id
  returning * into o;

  return to_jsonb(o);
end;
$$;


-- CANCEL THE ORDER. Same guards. Returns the removed row so the app can
-- put the stock back.
create or replace function public.gp_customer_delete_order(
  p_order_id text,
  p_phone    text,
  p_token    text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
begin
  if public.gp_customer_authed(p_phone, p_token) is not true then
    raise exception 'gp:not_signed_in';
  end if;

  select * into o
    from public.orders
   where id = p_order_id
     for update;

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

  delete from public.orders where id = p_order_id returning * into o;

  return to_jsonb(o);
end;
$$;
