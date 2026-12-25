-- Convert old order statuses to the new 3-state delivery flow
update orders set status = 'not_delivered' where status in ('pending', 'processing');
update orders set status = 'on_the_way' where status = 'shipped';
update orders set status = 'delivered' where status = 'delivered';

-- Allow phone-only orders (email no longer required)
alter table orders alter column customer_email drop not null;

-- Make sure the new shipping + phone columns exist
alter table orders add column if not exists customer_phone text;
alter table orders add column if not exists shipping_street text;
alter table orders add column if not exists shipping_building text;
alter table orders add column if not exists shipping_floor text;
alter table orders add column if not exists shipping_landmark text;
alter table products add column if not exists low_stock_threshold int;