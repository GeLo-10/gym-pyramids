alter table products add column if not exists low_stock_threshold int;

alter table orders add column if not exists customer_phone text;
alter table orders add column if not exists shipping_street text;
alter table orders add column if not exists shipping_building text;
alter table orders add column if not exists shipping_floor text;
alter table orders add column if not exists shipping_landmark text;
alter table orders alter column customer_email drop default;