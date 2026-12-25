-- =====================================================================
-- ADD EMAIL TO CUSTOMER ACCOUNTS
-- Run this once in Supabase -> SQL Editor -> New query -> Run.
--
-- Result after running:
--   * accounts hold a name, an email, a phone number and a password
--   * customers sign up with all four
--   * customers log in with EITHER their email OR their phone number
--   * no two accounts can share an email
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. The new column, plus a lowercase copy used for matching.
--    "Ahmed@Gmail.com" and "ahmed@gmail.com" are the same person, so the
--    comparison is done on the lowercase copy, while the original is kept
--    exactly as the customer typed it.
-- ---------------------------------------------------------------------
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
    (gen_random_uuid()::text, trim(p_name), v_email, v_email_key,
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


-- ---------------------------------------------------------------------
-- 4. PROOF
-- ---------------------------------------------------------------------
select 'email column added' as check,
       exists (
         select 1 from information_schema.columns
          where table_schema = 'public'
            and table_name   = 'customer_accounts'
            and column_name  = 'email'
       ) as ok;

select 'signup takes an email' as check,
       exists (
         select 1 from pg_proc
          where proname = 'gp_customer_signup'
            and pronargs = 4
       ) as ok;

select 'old 3 argument signup is gone' as check,
       not exists (
         select 1 from pg_proc where proname = 'gp_customer_signup' and pronargs = 3
       ) as ok;

select 'login takes an identifier' as check,
       exists (
         select 1 from pg_proc
          where proname = 'gp_customer_login'
            and pronargs = 2
       ) as ok;

select 'one account per email' as check,
       exists (
         select 1 from pg_indexes
          where schemaname = 'public'
            and indexname  = 'customer_accounts_email_key_uidx'
       ) as ok;
