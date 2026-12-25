-- Run this in the Supabase SQL Editor

-- 1. Create Products Table
CREATE TABLE products (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL,
  sale_price NUMERIC(10,2),
  description TEXT,
  image TEXT,
  category TEXT,
  is_featured BOOLEAN DEFAULT false,
  is_new BOOLEAN DEFAULT false,
  is_on_sale BOOLEAN DEFAULT false,
  is_enabled BOOLEAN DEFAULT true,
  is_out_of_stock BOOLEAN DEFAULT false,
  type TEXT DEFAULT 'physical',
  stock_quantity INTEGER DEFAULT 0,
  units_sold INTEGER DEFAULT 0,
  tags JSONB DEFAULT '[]'::jsonb,
  sizes JSONB DEFAULT '[]'::jsonb,
  size_stocks JSONB DEFAULT '{}'::jsonb,
  size_notes JSONB DEFAULT '{}'::jsonb,
  media JSONB DEFAULT '[]'::jsonb,
  variants JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- 2. Create Orders Table
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  items JSONB NOT NULL,
  total NUMERIC(10,2) NOT NULL,
  status TEXT DEFAULT 'pending',
  payment_method TEXT DEFAULT 'cash',
  payment_status TEXT DEFAULT 'unpaid',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- 3. Create Coupons Table
CREATE TABLE coupons (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL, -- 'percentage' or 'fixed'
  value NUMERIC(10,2) NOT NULL,
  min_order_amount NUMERIC(10,2) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  usage_count INTEGER DEFAULT 0,
  expiry_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- 4. Create Decorations Table
CREATE TABLE decorations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  is_enabled BOOLEAN DEFAULT true,
  image_url TEXT NOT NULL,
  position TEXT DEFAULT 'top-left',
  offset_x INTEGER DEFAULT 0,
  offset_y INTEGER DEFAULT 0,
  size INTEGER DEFAULT 100,
  animation_enabled BOOLEAN DEFAULT true,
  animation_direction TEXT DEFAULT 'swing',
  animation_speed INTEGER DEFAULT 3,
  movement_distance INTEGER DEFAULT 30,
  z_index INTEGER DEFAULT 999,
  click_url TEXT,
  start_date TIMESTAMP WITH TIME ZONE,
  end_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- Turn On Row Level Security (Allow public to freely read/insert/update for now as this is a prototype transition)
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE decorations ENABLE ROW LEVEL SECURITY;

-- Create Open Policies (Warning: In a real production system, secure these later!)
CREATE POLICY "Allow public read access to products" ON products FOR SELECT USING (true);
CREATE POLICY "Allow public insert to products" ON products FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update to products" ON products FOR UPDATE USING (true);
CREATE POLICY "Allow public delete from products" ON products FOR DELETE USING (true);

CREATE POLICY "Allow public read access to orders" ON orders FOR SELECT USING (true);
CREATE POLICY "Allow public insert to orders" ON orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update to orders" ON orders FOR UPDATE USING (true);
CREATE POLICY "Allow public delete from orders" ON orders FOR DELETE USING (true);

CREATE POLICY "Allow public read access to coupons" ON coupons FOR SELECT USING (true);
CREATE POLICY "Allow public insert to coupons" ON coupons FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update to coupons" ON coupons FOR UPDATE USING (true);
CREATE POLICY "Allow public delete from coupons" ON coupons FOR DELETE USING (true);

INSERT INTO settings (id, config) VALUES (1, '{"brand_name": "GYM PYRAMIDS", "logo_url": "", "currency": "EGP", "categories": ["T-Shirts", "Hoodies", "Bottoms", "Accessories"], "theme": {"primary_color": "#f59e0b", "accent_color": "#050505", "font_family_display": "Cinzel", "font_family_sans": "Outfit"}, "seo": {"meta_title": "Gym Pyramids", "meta_description": "", "keywords": []}, "features": {"enable_cart": true, "enable_registration": true, "enable_reviews": false}}'::jsonb) ON CONFLICT DO NOTHING;
INSERT INTO promo_bar (id, config) VALUES (1, '{"message_text": "ASCEND TO POWER", "is_enabled": true, "background_color": "black", "text_color": "amber-500", "scroll_speed": 15, "repeat_text": true, "position": "top", "scroll_enabled": true}'::jsonb) ON CONFLICT DO NOTHING;

CREATE POLICY "Allow public read access to decorations" ON decorations FOR SELECT USING (true);
CREATE POLICY "Allow public insert to decorations" ON decorations FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update to decorations" ON decorations FOR UPDATE USING (true);
CREATE POLICY "Allow public delete from decorations" ON decorations FOR DELETE USING (true);
