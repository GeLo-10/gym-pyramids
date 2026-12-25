-- =====================================================================
--  STEP 6 - lock the customer list + allow the browser to call the functions
--
--  Before this, "GET /rest/v1/customer_accounts" returned every customer's
--  name, phone number AND password hash to any anonymous visitor on the
--  internet. Direct access is revoked. A signed-in Supabase admin keeps
--  full access via the dashboard.
-- =====================================================================

alter table public.customer_accounts enable row level security;

-- Remove every existing policy on the table by name, whatever it is called.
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

-- The browser calls these five with the anon key.
grant execute on function public.gp_customer_signup(text, text, text) to anon, authenticated;
grant execute on function public.gp_customer_login(text, text) to anon, authenticated;
grant execute on function public.gp_customer_my_orders(text, text) to anon, authenticated;
grant execute on function public.gp_customer_update_order(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.gp_customer_delete_order(text, text, text) to anon, authenticated;
