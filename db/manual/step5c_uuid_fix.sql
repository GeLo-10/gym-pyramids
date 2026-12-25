-- One-line fix to gp_customer_update_order, applied in place.
-- products.id is a uuid column but order items carry it as text, so the
-- comparison failed with "operator does not exist: uuid = text".
do $gp$
declare
  v_def text;
begin
  select pg_get_functiondef(oid) into v_def
    from pg_proc
   where proname = 'gp_customer_update_order';

  if v_def like '%pp.id::text%' then
    raise notice 'ALREADY FIXED - nothing to do';
    return;
  end if;

  if v_def not like '%pp.id = v_item->>%' then
    raise exception 'target line not found - the full function has to be pasted instead';
  end if;

  execute replace(v_def, 'pp.id = v_item->>', 'pp.id::text = v_item->>');
  raise notice 'PATCH APPLIED';
end
$gp$;
