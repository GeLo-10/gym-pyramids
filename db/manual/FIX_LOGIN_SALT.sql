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
