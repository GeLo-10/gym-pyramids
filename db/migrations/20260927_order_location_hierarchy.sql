-- =====================================================================
--  GP: delivery-location hierarchy + customer order tracking
--
--  Run this file ONCE in the Supabase SQL Editor:
--  https://supabase.com/dashboard/project/ljnmpogtftnkiuxziqik/sql/new
--
--  It does three things:
--    1. Adds the governorate/center/area columns to orders.
--    2. Lets a customer read, edit and cancel ONLY their own orders
--       (identified by phone number + a private tracking token).
--    3. Closes a serious hole: customer_accounts (names, phone numbers and
--       password hashes) was readable by anyone on the internet.
--
--  Everything is idempotent, so re-running is safe.
-- =====================================================================


-- ---------------------------------------------------------------------
--  1. DELIVERY LOCATION HIERARCHY
--  Without this, placing an order fails with:
--  "Could not find the 'shipping_governorate' column of 'orders' in the schema cache"
-- ---------------------------------------------------------------------
alter table public.orders add column if not exists shipping_governorate     text;
alter table public.orders add column if not exists shipping_governorate_id  text;
alter table public.orders add column if not exists shipping_center          text;
alter table public.orders add column if not exists shipping_center_id       text;
alter table public.orders add column if not exists shipping_area            text;
alter table public.orders add column if not exists shipping_area_id         text;

-- Legacy two-level columns, kept in step with the new hierarchy.
alter table public.orders add column if not exists shipping_city     text;
alter table public.orders add column if not exists shipping_district text;

create index if not exists orders_governorate_idx on public.orders (shipping_governorate_id);


-- ---------------------------------------------------------------------
--  2. PHONE NUMBER HELPERS
--  The same person may type 01001234567, +201001234567 or 00201001234567,
--  so we compare on digits only and allow a country-code difference.
-- ---------------------------------------------------------------------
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

-- Searchable copy of the phone on each order.
alter table public.orders add column if not exists customer_phone_key text;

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

update public.orders
   set customer_phone_key = public.gp_phone_key(customer_phone)
 where customer_phone_key is distinct from public.gp_phone_key(customer_phone);

create index if not exists orders_customer_phone_key_idx
  on public.orders (customer_phone_key);


-- ---------------------------------------------------------------------
--  3. CUSTOMER ACCOUNTS: tracking token + searchable phone
-- ---------------------------------------------------------------------
alter table public.customer_accounts add column if not exists track_token text;
alter table public.customer_accounts add column if not exists phone_key    text;

update public.customer_accounts
   set phone_key = public.gp_phone_key(phone)
 where phone_key is distinct from public.gp_phone_key(phone);

create index if not exists customer_accounts_phone_key_idx
  on public.customer_accounts (phone_key);

-- The token is a secret second factor. Without it, anybody who guesses or
-- harvests a phone number could read that customer's orders.
create or replace function public.gp_customer_authed(p_phone text, p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ok boolean := false;
begin
  if p_token is null or length(trim(p_token)) < 32 then
    return false;
  end if;

  select exists (
    select 1
      from public.customer_accounts ca
     where ca.track_token = p_token
       and public.gp_phone_match(ca.phone, p_phone)
  ) into v_ok;

  return v_ok;
end;
$$;


-- ---------------------------------------------------------------------
--  4. SIGN UP
--  Returns the account plus its private tracking token. Never returns the
--  password hash. The token is generated here so the client cannot choose it.
-- ---------------------------------------------------------------------
create or replace function public.gp_customer_signup(
  p_name          text,
  p_phone         text,
  p_password_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key   text;
  v_token text;
  v_row   public.customer_accounts%rowtype;
begin
  if p_name is null or length(trim(p_name)) < 2 then
    raise exception 'gp:invalid_name';
  end if;

  v_key := public.gp_phone_key(p_phone);
  if v_key is null or length(v_key) < 9 then
    raise exception 'gp:invalid_phone';
  end if;

  if p_password_hash is null or length(p_password_hash) < 16 then
    raise exception 'gp:weak_password';
  end if;

  if exists (
    select 1 from public.customer_accounts ca
     where public.gp_phone_match(ca.phone, p_phone)
  ) then
    raise exception 'gp:phone_taken';
  end if;

  -- 244 bits of entropy, built from two UUIDs. (Plain string concatenation is
  -- used rather than ::bytea so this works on any Postgres version.)
  v_token := gen_random_uuid()::text || gen_random_uuid()::text;

  insert into public.customer_accounts (id, name, phone, phone_key, password_hash, track_token)
  values (gen_random_uuid()::text, trim(p_name), trim(p_phone), v_key, p_password_hash, v_token)
  returning * into v_row;

  return jsonb_build_object(
    'id',          v_row.id,
    'name',        v_row.name,
    'phone',       v_row.phone,
    'track_token', v_row.track_token
  );
end;
$$;


-- ---------------------------------------------------------------------
--  5. LOG IN
--  The browser hashes the password with PBKDF2 (as before) and sends the
--  hash; the database compares it. So a wrong password and an unknown
--  phone number produce exactly the same error, and no hash ever leaves
--  the database.
-- ---------------------------------------------------------------------
create or replace function public.gp_customer_login(
  p_phone         text,
  p_password_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      text;
  v_name    text;
  v_phone   text;
  v_hash    text;
  v_token   text;
begin
  if public.gp_phone_key(p_phone) is null then
    raise exception 'gp:invalid_credentials';
  end if;

  select ca.id::text, ca.name, ca.phone, ca.password_hash, ca.track_token
    into v_id, v_name, v_phone, v_hash, v_token
    from public.customer_accounts ca
   where public.gp_phone_match(ca.phone, p_phone)
   order by ca.id
   limit 1;

  if v_id is null then
    raise exception 'gp:invalid_credentials';
  end if;

  if v_hash is null or p_password_hash is null or v_hash <> p_password_hash then
    raise exception 'gp:invalid_credentials';
  end if;

  -- Accounts created before this migration have no token; mint one now.
  if v_token is null or length(v_token) < 32 then
    v_token := gen_random_uuid()::text || gen_random_uuid()::text;
    update public.customer_accounts
       set track_token = v_token
     where id::text = v_id;
  end if;

  return jsonb_build_object(
    'id',          v_id,
    'name',        v_name,
    'phone',       v_phone,
    'track_token', v_token
  );
end;
$$;


-- ---------------------------------------------------------------------
--  6. MY ORDERS  (order tracking)
--  Only reachable with a valid phone + token pair, and only ever returns
--  the rows belonging to that phone number.
-- ---------------------------------------------------------------------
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


-- ---------------------------------------------------------------------
--  7. EDIT MY ORDER (self-service, enforced here - not in the browser)
--  Ownership, status and the 24 hour window are all checked server side.
--  Only the address fields can be changed; items, total and status can not.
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
  o     public.orders%rowtype;
  v_gov text;
  v_area text;
begin
  -- "is not true" rather than "not ...", because a NULL result (an order with
  -- no phone on file, say) would otherwise slip through the guard.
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
        shipping_district       = v_area
   where id = p_order_id
  returning * into o;

  return to_jsonb(o);
end;
$$;


-- ---------------------------------------------------------------------
--  8. CANCEL MY ORDER (same guards as editing)
--  Returns the removed row so the app can put the stock back.
-- ---------------------------------------------------------------------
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
  -- "is not true" rather than "not ...", because a NULL result (an order with
  -- no phone on file, say) would otherwise slip through the guard.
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


-- ---------------------------------------------------------------------
--  9. CLOSE THE CUSTOMER ACCOUNTS LEAK
--  Before this, "GET /rest/v1/customer_accounts" returned every customer's
--  name, phone number and PBKDF2 password hash to any anonymous visitor.
--  Direct table access is now revoked; the app uses the functions above.
--  A signed-in Supabase admin keeps full access.
-- ---------------------------------------------------------------------
alter table public.customer_accounts enable row level security;

do $$
declare
  pol record;
begin
  for pol in
    select policyname
      from pg_policies
     where schemaname = 'public'
       and tablename   = 'customer_accounts'
  loop
    execute format('drop policy if exists %I on public.customer_accounts', pol.policyname);
  end loop;
end $$;

create policy "GP Admin Customer Accounts"
  on public.customer_accounts
  for all to authenticated
  using (true)
  with check (true);

-- The browser needs to call these five functions with the anon key.
grant execute on function public.gp_customer_signup(text, text, text) to anon, authenticated;
grant execute on function public.gp_customer_login(text, text)         to anon, authenticated;
grant execute on function public.gp_customer_my_orders(text, text)      to anon, authenticated;
grant execute on function public.gp_customer_update_order(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.gp_customer_delete_order(text, text, text)       to anon, authenticated;


-- ---------------------------------------------------------------------
--  10. VERIFY  ->  expect 7 rows, all "text"
-- ---------------------------------------------------------------------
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
