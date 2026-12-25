export type ProductType = 'physical' | 'digital' | 'service';
export type OrderStatus = 'not_delivered' | 'on_the_way' | 'delivered' | 'cancelled';
export type UserRole = 'admin' | 'manager' | 'editor' | 'customer';

export interface ProductMedia {
  id: string;
  type: 'image' | 'video';
  url: string;
  alt?: string;
  sort_order: number;
}

export interface ProductVariant {
  id: string;
  name: string; // e.g., "Size: XL", "Color: Gold"
  sku: string;
  price_override?: number;
  stock_quantity: number;
  attributes: Record<string, string>;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  compare_at_price?: number;
  sale_price?: number;
  description: string;
  image: string; // Featured image
  media: ProductMedia[];
  category: string;
  type: ProductType;
  variants: ProductVariant[];
  sizes?: string[];
  size_stocks?: Record<string, number>;
  size_notes?: Record<string, string>;
  colors?: string[];
  color_images?: Record<string, string | string[]>;
  color_stocks?: Record<string, number>;
  color_size_stocks?: Record<string, Record<string, number>>;
  size_guide_url?: string;
  stock_quantity?: number; // Total stock if no variants exist
  low_stock_threshold?: number; // Optional customer-facing "only X left" warning
  units_sold?: number; // Total number of units sold (Best Sellers tracking)
  tags: string[];
  is_featured: boolean;
  is_new: boolean;
  is_on_sale: boolean;
  sale_ends_at?: string | null;
  is_enabled: boolean;
  is_out_of_stock: boolean;
  allows_design?: boolean; // when true, this shirt shows the design picker
  created_at: string;
  updated_at: string;
  seo_title?: string;
  seo_description?: string;
}

export interface CartItem extends Product {
  quantity: number;
  selected_variant_id?: string;
  selected_size?: string;
  selected_color?: string;
  design?: {
    id: string;
    name: string;
    color: string;
    image_url: string;
  };
}

export interface OrderItem {
  id: string;
  product_id: string;
  variant_id?: string;
  selected_size?: string;
  selected_color?: string;
  name: string;
  price: number;
  quantity: number;
  /** Units made free by an automatic offer. They are charged at price 0. */
  free_quantity?: number;
  image: string;
  design_name?: string;
  design_image?: string;
}

export interface Order {
  id: string;
  customer_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  shipping_address: string;
  shipping_building?: string;
  shipping_floor?: string;
  shipping_street?: string;
  shipping_landmark?: string;
  // Delivery hierarchy: governorate -> city/center -> area/village.
  shipping_governorate?: string;
  shipping_governorate_id?: string;
  shipping_center?: string;
  shipping_center_id?: string;
  shipping_area?: string;
  shipping_area_id?: string;
  // Legacy two-level columns (kept for older orders and reports).
  shipping_city?: string;
  shipping_district?: string;
  items: OrderItem[];
  /** The offer that was applied to this order, kept for the record. */
  applied_offer?: {
    id: string;
    name: string;
    kind: OfferKind;
    label: string;
    savings: number;
  } | null;
  total: number;
  status: OrderStatus;
  payment_method: 'cash' | 'online' | 'transfer';
  payment_status: 'pending' | 'paid' | 'failed';
  notes?: string;
  created_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: 'active' | 'banned' | 'pending';
  avatar?: string;
  created_at: string;
  last_login?: string;
}

export interface CustomerAccount {
  id: string;
  name: string;
  phone: string;
  password_hash: string;
  created_at: string;
}

export interface HomepageSection {
  id: string;
  type: 'hero' | 'featured_grid' | 'banner' | 'slider' | 'collection_row' | 'promo_bar' | 'html';
  title: string;
  subtitle?: string;
  content: any; // Flexible depending on type
  is_enabled: boolean;
  sort_order: number;
  settings: {
    background_color?: string;
    text_color?: string;
    animation_effect?: 'fade' | 'slide' | 'zoom' | 'none';
    animation_speed?: number;
    padding_y?: string;
  };
}

export interface Review {
  id: string;
  customer_name: string;
  rating: number; // 1 - 5
  comment: string;
  product_name?: string;
  image_url?: string; // First photo. Kept in step with image_urls for older data
  image_urls?: string[]; // Every photo for this review, first one is the cover
  is_enabled: boolean;
  created_at: string;
}

// One piece of printing work done for a customer, on a shirt they sent us. It
// is shown to visitors in its own section, apart from the ordinary reviews, so
// the two are never mixed up.
export interface PrintedWork {
  id: string;
  customer_name: string;
  printed_text: string; // What was printed on the shirt
  rating?: number; // Optional, 1 - 5
  image_urls?: string[]; // Photos of the finished shirt
  video_url?: string; // Optional short video of the finished shirt
  is_enabled: boolean;
  created_at: string;
}

export interface SiteSettings {
  logo_url: string;
  favicon_url?: string;
  brand_name: string;
  currency: string;
  currency_symbol: string;
  tax_rate: number;
  shipping_fee: number;
  social_links: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  theme: {
    primary_color: string;
    accent_color: string;
    font_family_display: string;
    font_family_sans: string;
  };
  seo: {
    meta_title: string;
    meta_description: string;
    keywords: string[];
  };
  features: {
    enable_cart: boolean;
    enable_registration: boolean;
    enable_reviews: boolean;
  };
  categories: string[];
  reviews?: Review[];
  global_size_guide_url?: string;
  contact_email?: string;
  designs?: ShirtDesign[];

  size_recommendation?: {
    enabled: boolean;
    unit_label?: string;
    sizes: {
      size: string;
      weight_min: number;
      weight_max: number;
      height_min: number;
      height_max: number;
    }[];
  };
  shirt_sizes?: {
    short?: string[];
    long?: string[];
  };
  shirt_stocks?: {
    short?: Record<string, Record<string, number> | number>;
    long?: Record<string, Record<string, number> | number>;
  };
  printed_work?: PrintedWork[];
}

export interface SizeRecRow {
  size: string;
  weight_min: number;
  weight_max: number;
  height_min: number;
  height_max: number;
}

export type ShirtColor = 'red' | 'black' | 'white';

export type SleeveType = 'short' | 'long';

export interface ShirtDesign {
  id: string;
  name: string;
  color: ShirtColor;
  sleeve: SleeveType;
  image_url: string;
  back_image_url?: string;
  is_enabled: boolean;
  created_at?: string;
}

export const DEFAULT_SIZE_RECOMMENDATION_SIZES: SizeRecRow[] = [
  { size: 'S', weight_min: 51, weight_max: 57, height_min: 165, height_max: 173 },
  { size: 'M', weight_min: 58, weight_max: 73, height_min: 170, height_max: 181 },
  { size: 'L', weight_min: 74, weight_max: 82, height_min: 178, height_max: 189 },
  { size: 'XL', weight_min: 83, weight_max: 91, height_min: 186, height_max: 196 },
  { size: 'XXL', weight_min: 92, weight_max: 102, height_min: 193, height_max: 203 },
];

export interface UserActivity {
  id: string;
  user_id?: string;
  session_id: string;
  type: 'page_view' | 'product_hover' | 'product_click' | 'add_to_cart' | 'scroll_depth' | 'checkout_start' | 'purchase';
  path: string;
  metadata: {
    product_id?: string;
    scroll_percentage?: number;
    time_spent_seconds?: number;
    element_id?: string;
  };
  device: string;
  timestamp: string;
}

export interface AdminLog {
  id: string;
  admin_id: string;
  admin_name: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details: string;
  timestamp: string;
}

export enum ViewState {
  STORE = 'store',
  SHOP = 'shop',
  BEST_SELLERS = 'best_sellers',
  NEW_ARRIVALS = 'new_arrivals',
  SALE = 'sale',
  PRODUCT_DETAIL = 'product_detail',
  CART = 'cart',
  CHECKOUT = 'checkout',
  ADMIN = 'admin',
  ABOUT = 'about',
  CONTACT = 'contact',
  PROFILE = 'profile'
}

export type OfferKind = 'bogo' | 'percent' | 'fixed';

/** An offer can be limited to one sleeve length, or cover both. */
export type OfferSleeve = 'any' | 'short' | 'long';

/**
 * A promotion the customer never has to type anything for. Scoped to one
 * product category so a new product in that category is covered instantly.
 */
export interface Offer {
  id: string;
  name: string;
  category: string;
  kind: OfferKind;
  /**
   * Which sleeves this offer covers. 'any' means both, and is the default so
   * an offer saved before this field existed keeps working.
   */
  sleeve?: OfferSleeve;
  /** bogo: how many they buy */
  buy_qty?: number | null;
  /** bogo: how many of those come free */
  get_qty?: number | null;
  /** percent: 0-100 */
  discount_percent?: number | null;
  /** fixed: EGP off */
  discount_amount?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active: boolean;
  usage_limit?: number | null;
  used_count?: number;
  created_at?: string;
}

export interface PromoBarSettings {  id: string;
  message_text: string;
  discount_code?: string;
  background_color: string;
  text_color: string;
  action_url?: string;
  is_enabled: boolean;
  position: 'top' | 'bottom';
  scroll_enabled: boolean;
  scroll_speed: number;
  repeat_text: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  min_order_amount: number;
  is_active: boolean;
  usage_count: number;
  created_at: string;
  expiry_date?: string;
}

export interface FloatingDecoration {
  id: string;
  is_enabled: boolean;
  image_url: string;
  position: 'top-left' | 'top-right' | 'custom';
  offset_x: number;
  offset_y: number;
  size: number;
  animation_enabled: boolean;
  animation_direction: 'left-to-right' | 'right-to-left' | 'swing';
  animation_speed: number;
  movement_distance: number;
  z_index: number;
  click_url?: string;
  start_date?: string;
  end_date?: string;
  created_at: string;
  updated_at: string;
}