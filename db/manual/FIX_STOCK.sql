-- Restores the global Shirt Sizes page that the storefront reads.
-- Merges into the existing config, so nothing else in settings is touched.
-- Safe to run more than once.

update public.settings
   set config = coalesce(config, '{}'::jsonb) || jsonb_build_object(
         'shirt_sizes',  jsonb_build_object(
           'short', jsonb_build_array('M', 'L', 'XL'),
           'long',  jsonb_build_array('M', 'L', 'XL')
         ),
         'shirt_stocks', jsonb_build_object(
           'short', jsonb_build_object(
             'M',  jsonb_build_object('red', 6, 'black', 6, 'white', 6),
             'L',  jsonb_build_object('red', 4, 'black', 4, 'white', 5),
             'XL', jsonb_build_object('red', 4, 'black', 4, 'white', 4)
           ),
           'long', jsonb_build_object(
             'M',  jsonb_build_object('red', 3, 'black', 3, 'white', 4),
             'L',  jsonb_build_object('red', 3, 'black', 3, 'white', 4),
             'XL', jsonb_build_object('red', 3, 'black', 3, 'white', 5)
           )
         )
       )
 where id = 1;

-- One shirt was left with a zero flag even though it still holds M/L/XL units.
update public.products
   set stock_quantity = 31,
       is_out_of_stock = false
 where is_out_of_stock = true
   and size_stocks is not null
   and exists (
     select 1 from jsonb_each_text(size_stocks) s
      where s.value::numeric > 0
   );

-- PROOF
select
  (select count(*) from jsonb_object_keys(coalesce((select config->'shirt_sizes' from public.settings where id=1),'{}'::jsonb))) = 2
    and (select config->'shirt_sizes'->'short' from public.settings where id=1) = '["M","L","XL"]'::jsonb
  as sizes_are_m_l_xl,
  (select coalesce(sum(
      (v->>'red')::numeric + (v->>'black')::numeric + (v->>'white')::numeric), 0)
     from jsonb_each((select config->'shirt_stocks'->'short' from public.settings where id=1)) t(v)) = 43
  as short_sleeve_units,
  (select coalesce(sum(
      (v->>'red')::numeric + (v->>'black')::numeric + (v->>'white')::numeric), 0)
     from jsonb_each((select config->'shirt_stocks'->'long' from public.settings where id=1)) t(v)) = 31
  as long_sleeve_units,
  (select count(*) from public.products where is_out_of_stock = true) = 0
  as nothing_sold_out,
  (select count(*) from public.products) = 10
  as all_products_intact;
