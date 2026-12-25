create extension if not exists pgcrypto with schema extensions;

alter function public.gp_place_order(jsonb, jsonb, jsonb)
  set search_path = 'extensions';

select 'tracking token works' as check,
       (select length(encode(extensions.gen_random_bytes(12), 'hex')) = 24) as ok;
