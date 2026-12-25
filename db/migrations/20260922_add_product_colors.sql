-- Add support for product colors in the shop
-- Run this in the Supabase SQL Editor

alter table public.products
  add column if not exists colors text[] default '{}',
  add column if not exists color_images jsonb default '{}'::jsonb,
  add column if not exists color_stocks jsonb default '{}'::jsonb,
  add column if not exists color_size_stocks jsonb default '{}'::jsonb;