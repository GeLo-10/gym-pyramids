-- =====================================================================
--  STEP 3 - the secret tracking token
--
--  A phone number on its own is not safe to trust: numbers get shared and
--  guessed, and an order contains a home address. So each account also gets
--  a long random token that only the customer's own browser holds. Knowing
--  the phone number is not enough to read someone's orders.
-- =====================================================================

alter table public.customer_accounts add column if not exists track_token text;
alter table public.customer_accounts add column if not exists phone_key    text;

update public.customer_accounts
   set phone_key = public.gp_phone_key(phone)
 where phone_key is distinct from public.gp_phone_key(phone);

create index if not exists customer_accounts_phone_key_idx
  on public.customer_accounts (phone_key);

-- Returns true only when the token really belongs to that phone number.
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
