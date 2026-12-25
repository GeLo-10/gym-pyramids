-- Customer accounts: phone number + password (no email required)
create table if not exists customer_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null unique,
  password_hash text not null,
  created_at timestamptz default now()
);

-- Enable row level security but allow public access from the anon key
-- (the app hashes passwords before sending them)
alter table customer_accounts enable row level security;

create policy "public read customer_accounts"
  on customer_accounts for select
  to anon, authenticated
  using (true);

create policy "public insert customer_accounts"
  on customer_accounts for insert
  to anon, authenticated
  with check (true);

-- Order tracking columns
alter table orders add column if not exists customer_phone text;
alter table orders add column if not exists shipping_street text;
alter table orders add column if not exists shipping_building text;
alter table orders add column if not exists shipping_floor text;
alter table orders add column if not exists shipping_landmark text;
alter table orders alter column customer_email drop not null;

-- 3-state delivery flow: migrate old statuses
update orders set status = 'not_delivered' where status in ('pending', 'processing');
update orders set status = 'on_the_way' where status = 'shipped';

-- Per-product low stock warning
alter table products add column if not exists low_stock_threshold int;