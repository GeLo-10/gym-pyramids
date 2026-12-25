-- =====================================================================
--  STEP 4 - sign up and log in
--
--  The browser still hashes the password (PBKDF2) exactly as before, and
--  sends the hash. The database compares it, so the password hash never
--  travels back to the browser and a wrong password is indistinguishable
--  from an unknown phone number.
-- =====================================================================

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

  -- 244 bits of entropy from two UUIDs. Plain concatenation rather than
  -- ::bytea so this works on any Postgres version.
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
  v_id    text;
  v_name  text;
  v_phone text;
  v_hash  text;
  v_token text;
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

  -- Accounts made before this change have no token; mint one now.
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
