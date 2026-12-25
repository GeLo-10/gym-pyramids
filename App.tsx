import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Navbar from './components/Navbar';
import StoreFront from './components/StoreFront';
import ProductDetails from './components/ProductDetails';
import PromoBar from './components/PromoBar';
import AdminDashboard from './components/AdminDashboard';
import Checkout from './components/Checkout';
import OrderConfirmation from './components/OrderConfirmation';
import { effectivePrice } from './lib/sale';
import { bestOfferFor, cartLineKey } from './lib/offers';
import AboutPage from './components/AboutPage';
import ContactPage from './components/ContactPage';
import CustomerPortal, { CustomerSession } from './components/CustomerPortal';

import PharaonicBackground from './components/PharaonicBackground';
import ThreePyramidCanvas from './components/ThreePyramidCanvas';
import AncientToast from './components/AncientToast';
import Cart from './components/Cart';
import FloatingLayer from './components/FloatingLayer';
import AdminLogin from './components/AdminLogin';
import { AdminRole, AdminRoleRow, findAdminRow, getDisplayName, normalizeEmail } from './lib/adminAccess';
import { loadAdminRoles } from './lib/adminRoles';
import { trackMeta } from './lib/metaPixel';
import { supabase } from './lib/supabase';import { productSleeve, decrementShirtStock, decrementProductStock, incrementShirtStock, incrementProductStock } from './lib/shirtStock';
import {
  Product,
  CartItem,
  ViewState,
  HomepageSection,
  Order,
  User,
  UserActivity,
  AdminLog,
  PromoBarSettings,
  FloatingDecoration,
  SiteSettings,
  Coupon,
  Offer,
  ShirtDesign,
  OrderItem
} from './types';
import {
  dbProducts,
  dbOrders,
  dbUsers,
  dbSections,
  dbActivity,
  dbLogs,
  dbSettings,
  dbPromoBar,
  dbDecorations,
  dbCoupons,
  dbOffers,
  dbCustomers,
  normalizePhone
} from './database';

const DEFAULT_SETTINGS: SiteSettings = {
  brand_name: 'GYM PYRAMIDS',
  logo_url: '',
  global_size_guide_url: '',
  contact_email: '',
  currency: 'EGP',
  currency_symbol: 'EGP',
  tax_rate: 0,
  shipping_fee: 0,
  social_links: {},
  theme: {
    primary_color: '#f59e0b',
    accent_color: '#050505',
    font_family_display: 'Cinzel',
    font_family_sans: 'Outfit'
  },
  seo: {
    meta_title: 'Gym Pyramids | Legacy of Strength',
    meta_description: 'Premium supplements and performance gear.',
    keywords: ['gym', 'fitness', 'supplements']
  },
  features: {
    enable_cart: true,
    enable_registration: true,
    enable_reviews: false
  },
  categories: ['T-Shirts']
};

const DEFAULT_PROMO_BAR: PromoBarSettings = {
  id: '1',
  message_text: 'ASCEND TO POWER',
  is_enabled: true,
  background_color: 'black',
  text_color: 'amber-500',
  scroll_speed: 15,
  repeat_text: true,
  position: 'top',
  scroll_enabled: true,
};

function normalizeSettings(raw: any): SiteSettings {
  const base: SiteSettings = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    social_links: { ...base.social_links, ...(raw.social_links && typeof raw.social_links === 'object' ? raw.social_links : {}) },
    theme: { ...base.theme, ...(raw.theme && typeof raw.theme === 'object' ? raw.theme : {}) },
    seo: { ...base.seo, ...(raw.seo && typeof raw.seo === 'object' ? raw.seo : {}) },
    features: { ...base.features, ...(raw.features && typeof raw.features === 'object' ? raw.features : {}) },
    categories: Array.isArray(raw.categories) ? raw.categories : base.categories
  };
}

// The public build is made with VITE_ADMIN_ENABLED=false. It has no admin
// button, no ?admin=1 route and cannot open the dashboard. The private admin
// build keeps the dashboard available.
const ADMIN_ENABLED = import.meta.env.VITE_ADMIN_ENABLED !== 'false';

// The private admin build can start directly on the login screen (useful on a
// phone, where opening a file with ?admin=1 is awkward).
const ADMIN_DEFAULT = import.meta.env.VITE_ADMIN_DEFAULT === 'true';

// Admin-only telemetry. The public build skips it entirely so a visitor never
// calls the locked admin-only `activity_logs` table (which returns 401).
const logActivity = (
  type: UserActivity['type'],
  path: string,
  metadata: any = {},
) => {
  if (!ADMIN_ENABLED) return;
  void dbActivity.log(type, path, metadata);
};

const App: React.FC = () => {
  // Basic View State
  // Add ?admin=1 to the link to land straight on the admin login/dashboard.
  const [view, setView] = useState<ViewState>(() =>
    ADMIN_ENABLED &&
    typeof window !== 'undefined' &&
    (ADMIN_DEFAULT || new URLSearchParams(window.location.search).get('admin') === '1')
      ? ViewState.ADMIN
      : ViewState.STORE
  );
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [pendingColor, setPendingColor] = useState<string>('');
  const [isScrolled, setIsScrolled] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [adminName, setAdminName] = useState('Admin');
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRow[]>([]);
  const [rolesFromTable, setRolesFromTable] = useState(false);

  // Data State
  const [products, setProducts] = useState<Product[]>([]);
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [activity, setActivity] = useState<UserActivity[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [logs, setLogs] = useState<AdminLog[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [promoBar, setPromoBar] = useState<PromoBarSettings | null>(null);
  const [decorations, setDecorations] = useState<FloatingDecoration[]>([]);

  // Customer account session (phone + password, not Supabase auth)
  const [customer, setCustomer] = useState<CustomerSession | null>(() => {
  try {
  const raw = localStorage.getItem('gp_customer');
  if (!raw) return null;
  const saved = JSON.parse(raw);
  // A session saved before accounts carried an email has no email field, so it
  // is filled in as an empty string rather than left undefined.
  return saved ? { ...saved, email: saved.email || '' } : null;
  } catch {
  return null;
    }
  });

  // The order just saved, shown on the confirmation screen until dismissed.
  const [placedOrder, setPlacedOrder] = useState<Order | null>(null);

  // This customer's orders, loaded from the database for the signed-in phone
  // number. The `orders` list cannot be used here: with a visitor's key
  // Supabase returns no rows at all, so tracking has to come from its own query.
  const [trackedOrders, setTrackedOrders] = useState<Order[]>([]);

  // Re-reads the customer's orders from the database.
  const loadCustomerOrders = useCallback(async (session: CustomerSession) => {
    try {
      const mine = await dbCustomers.myOrders(session.phone, session.token);
      setTrackedOrders(mine);
    } catch (err) {
      // A session saved before this change has no token, so ask them to log in again.
      console.error('Could not load orders:', err);
      setTrackedOrders([]);
    }
  }, []);

  // Reads the owner-controlled access list and applies it to the current
  // Supabase session. Used at boot, on auth changes and right after login.
  const applySession = async (session: any): Promise<boolean> => {
    if (!session) {
      setIsLoggedIn(false);
      setAdminEmail(null);
      setAdminRole(null);
      setAdminName('Admin');
      return false;
    }
    const { rows, fromTable } = await loadAdminRoles();
    setAdminRoles(rows);
    setRolesFromTable(fromTable);
    const email: string | null = session.user?.email ?? null;
    const row = findAdminRow(email, rows);
    const metaRole = session.user?.user_metadata?.role;
    const ok = !!row && (metaRole === 'owner' || metaRole === 'admin');
    setIsLoggedIn(ok);
    setAdminEmail(ok ? email : null);
    setAdminRole(ok ? row!.role : null);
    setAdminName(ok ? session.user?.user_metadata?.display_name || row!.display_name || getDisplayName(email) : 'Admin');
    return ok;
  };

  // Re-track on every visit, so a new order shows up after a page refresh.
  useEffect(() => {
    if (customer?.token) void loadCustomerOrders(customer);
  }, [customer?.id, customer?.token, loadCustomerOrders]);

  // Re-read every time the account page is opened, not just on first load.
  // Otherwise a customer who is already signed in would keep seeing the status
  // from when they last opened it, and never see the admin mark it on the way.
  useEffect(() => {
    if (view === ViewState.PROFILE && customer?.token) void loadCustomerOrders(customer);
  }, [view, customer?.id, customer?.token, loadCustomerOrders]);

  const customerOrders = useMemo(() => {
    if (!customer) return [];
    const target = normalizePhone(customer.phone);
    return trackedOrders
      .filter(o => {
        const p = normalizePhone(o.customer_phone || '');
        return p && (p === target || p.endsWith(target) || target.endsWith(p));
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [trackedOrders, customer]);

  const handleCustomerLogin = async (identifier: string, password: string) => {
    const identity = await dbCustomers.login(identifier, password);
    const session: CustomerSession = { id: identity.id, name: identity.name, email: identity.email, phone: identity.phone, token: identity.token };
    setCustomer(session);
    localStorage.setItem('gp_customer', JSON.stringify(session));
    showToast("WELCOME BACK");
  };

  const handleCustomerSignup = async (name: string, email: string, phone: string, password: string) => {
    const identity = await dbCustomers.signup(name, email, phone, password);
    const session: CustomerSession = { id: identity.id, name: identity.name, email: identity.email, phone: identity.phone, token: identity.token };
    setCustomer(session);
    localStorage.setItem('gp_customer', JSON.stringify(session));
    showToast("ACCOUNT CREATED");
  };

  const handleCustomerLogout = () => {
    setCustomer(null);
    setTrackedOrders([]);
    localStorage.removeItem('gp_customer');
    showToast("SIGNED OUT");
  };

  // ---- Customer self-service: edit / delete within 24 hours ----
  // The 24 hour rule, ownership and the "don't change items" rule are all
  // re-checked by the database; this check only keeps the UI honest.
  const ORDER_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

  const canCustomerModifyOrder = (order: Order) => {
    if (order.status === 'delivered' || order.status === 'cancelled') return false;
    const age = Date.now() - new Date(order.created_at).getTime();
    return age >= 0 && age < ORDER_EDIT_WINDOW_MS;
  };

  type StockDelta = { productId: string; size?: string; color?: string; qty: number };

  // Works out how stock must move when a customer changes the items on an
  // order. A positive quantity means the pieces go back into stock, a negative
  // one means they are claimed. Lines are grouped by product/size/colour so
  // going from 1 to 3 becomes a single "claim 2" instead of two movements.
  const buildStockPlan = (before: OrderItem[], after: OrderItem[] | undefined): StockDelta[] => {
    if (!after) return [];
    const keyOf = (i: OrderItem) => [i.product_id, i.selected_size || '', i.selected_color || ''].join('|');
    const tally = new Map<string, { ref: OrderItem; qty: number }>();

    for (const i of before) {
      const k = keyOf(i);
      const entry = tally.get(k) || { ref: i, qty: 0 };
      entry.qty += i.quantity || 0;
      tally.set(k, entry);
    }
    for (const i of after) {
      const k = keyOf(i);
      const entry = tally.get(k) || { ref: i, qty: 0 };
      entry.qty -= i.quantity || 0;
      tally.set(k, entry);
    }

    return [...tally.values()]
      .filter(e => e.qty !== 0)
      .map(e => ({ productId: e.ref.product_id, size: e.ref.selected_size, color: e.ref.selected_color, qty: e.qty }));
  };

  // Applies a stock plan. Never allowed to fail the order edit itself: stock
  // is bookkeeping, and the database has already saved the order by this point.
  const applyStockPlan = async (plan: StockDelta[]) => {
    if (plan.length === 0) return;
    try {
      let nextSettings = settings;
      let nextProducts = products;

      for (const d of plan) {
        const product = nextProducts.find(p => p.id === d.productId);
        if (!product) continue;
        const step = Math.abs(d.qty);
        const returning = d.qty > 0;

        if (product.category === 'Best Sellers' || product.category === 'New Arrivals') {
          const moved = returning
            ? incrementProductStock(product, d.size, d.color, step)
            : decrementProductStock(product, d.size, d.color, step);
          nextProducts = nextProducts.map(p => (p.id === product.id ? moved : p));
        } else if (nextSettings) {
          const sleeve = productSleeve(product);
          nextSettings = returning
            ? incrementShirtStock(nextSettings, sleeve, d.size, d.color, step) || nextSettings
            : decrementShirtStock(nextSettings, sleeve, d.size, d.color, step) || nextSettings;
        }
      }

      if (nextSettings && JSON.stringify(nextSettings) !== JSON.stringify(settings)) {
        setSettings(nextSettings);
        await dbSettings.update(nextSettings);
      }
      if (JSON.stringify(nextProducts) !== JSON.stringify(products)) {
        setProducts(nextProducts);
        for (const p of nextProducts) {
          const touched = plan.filter(d => d.productId === p.id);
          if (touched.length === 0) continue;
          await dbProducts.update(p.id, {
            stock_quantity: perProductTotal(p),
            color_stocks: p.color_stocks,
            color_size_stocks: p.color_size_stocks,
            size_stocks: p.size_stocks,
            is_out_of_stock: perProductTotal(p) <= 0
          });
        }
      }
    } catch (err) {
      console.error('Stock could not be updated after the order edit:', err);
    }
  };

  const handleUpdateCustomerOrder = async (
    orderId: string,
    updates: { customer_phone?: string; shipping_address?: string; shipping_street?: string; shipping_building?: string; shipping_floor?: string; shipping_landmark?: string; shipping_governorate?: string; shipping_governorate_id?: string; shipping_center?: string; shipping_center_id?: string; shipping_area?: string; shipping_area_id?: string; items?: OrderItem[] }
  ) => {
    if (!customer) throw new Error('Please log in first.');

    const clean: Record<string, unknown> = {};
    if (updates.customer_phone !== undefined) clean.customer_phone = updates.customer_phone;
    if (updates.shipping_address !== undefined) clean.shipping_address = updates.shipping_address;
    if (updates.shipping_street !== undefined) clean.shipping_street = updates.shipping_street;
    if (updates.shipping_building !== undefined) clean.shipping_building = updates.shipping_building;
    if (updates.shipping_floor !== undefined) clean.shipping_floor = updates.shipping_floor;
    if (updates.shipping_landmark !== undefined) clean.shipping_landmark = updates.shipping_landmark;
    if (updates.shipping_governorate !== undefined) clean.shipping_governorate = updates.shipping_governorate;
    if (updates.shipping_governorate_id !== undefined) clean.shipping_governorate_id = updates.shipping_governorate_id;
    if (updates.shipping_center !== undefined) clean.shipping_center = updates.shipping_center;
    if (updates.shipping_center_id !== undefined) clean.shipping_center_id = updates.shipping_center_id;
    if (updates.shipping_area !== undefined) clean.shipping_area = updates.shipping_area;
    if (updates.shipping_area_id !== undefined) clean.shipping_area_id = updates.shipping_area_id;
    // Keep the legacy two-level columns in step with the new hierarchy.
    if (updates.shipping_governorate !== undefined) clean.shipping_city = updates.shipping_governorate;
    if (updates.shipping_area !== undefined) clean.shipping_district = updates.shipping_area;
    if (updates.items !== undefined) clean.items = updates.items;

    // Stock has to follow the item change, so work out the difference between
    // what the order had and what it has now, before asking the database to save.
    const previous = trackedOrders.find(o => o.id === orderId);
    const stockPlan = buildStockPlan(previous?.items || [], updates.items);

    const saved = await dbCustomers.updateOrder(orderId, customer.phone, customer.token, clean);

    // Trust the database, not the form.
    setTrackedOrders(prev => prev.map(o => (o.id === orderId ? saved : o)));
    setOrders(prev => prev.map(o => (o.id === orderId ? saved : o)));
    await applyStockPlan(stockPlan);
    showToast("ORDER UPDATED");
  };

  const handleDeleteCustomerOrder = async (orderId: string) => {
    if (!customer) throw new Error('Please log in first.');

    // Cancel in the database first: if the 24 hour window has closed, the
    // database refuses and nothing is touched here.
    const removed = await dbCustomers.deleteOrder(orderId, customer.phone, customer.token);
    const order = removed as Order;

    // Give the stock back, mirroring the decrement done at checkout.
    let nextSettings = settings;
    let nextProducts = products;
    for (const item of order.items) {
      const product = products.find(p => p.id === item.product_id);
      if (!product) continue;
      if (product.category === 'Best Sellers' || product.category === 'New Arrivals') {
        const inc = incrementProductStock(product, item.selected_size, item.selected_color, item.quantity);
        nextProducts = nextProducts.map(p => (p.id === product.id ? inc : p));
      } else if (nextSettings) {
        const sleeve = productSleeve(product);
        nextSettings = incrementShirtStock(nextSettings, sleeve, item.selected_size, item.selected_color, item.quantity) || nextSettings;
      }
    }

    if (nextSettings && settings && JSON.stringify(nextSettings) !== JSON.stringify(settings)) {
      setSettings(nextSettings);
      await dbSettings.update(nextSettings);
    }
    if (JSON.stringify(nextProducts) !== JSON.stringify(products)) {
      setProducts(nextProducts);
      for (const p of nextProducts) {
        const returnedQty = order.items.filter(i => i.product_id === p.id).reduce((a, i) => a + i.quantity, 0);
        if (returnedQty > 0) {
          await dbProducts.update(p.id, {
            stock_quantity: perProductTotal(p),
            color_stocks: p.color_stocks,
            color_size_stocks: p.color_size_stocks,
            size_stocks: p.size_stocks,
            is_out_of_stock: perProductTotal(p) <= 0
          });
        }
      }
    }

    setOrders(prev => prev.filter(o => o.id !== orderId));
    setTrackedOrders(prev => prev.filter(o => o.id !== orderId));
    showToast("ORDER DELETED");
  };

  // Per-product own stock total (Best Sellers / New Arrivals have their own),
  // independent of the global Shirt Sizes page.
  const perProductTotal = (p: Product): number => {
    const css = p.color_size_stocks;
    if (css && Object.keys(css).length > 0) {
      return Object.values(css).reduce((a, m) => a + Object.values(m || {}).reduce((x, y) => x + (y || 0), 0), 0);
    }
    const cs = p.color_stocks;
    if (cs && Object.keys(cs).length > 0) return Object.values(cs).reduce((a, v) => a + (v || 0), 0);
    const ss = p.size_stocks;
    if (ss && Object.keys(ss).length > 0) return Object.values(ss).reduce((a, v) => a + (v || 0), 0);
    if (p.variants && p.variants.length > 0) return p.variants.reduce((a, v) => a + (v.stock_quantity || 0), 0);
    return p.stock_quantity || 0;
  };

  // Cart State
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('cart');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  // Toast State
  const [toast, setToast] = useState<{ message: string; visible: boolean }>({ message: '', visible: false });

  // Cart pricing that respects a timed sale having ended, and applies the best
  // running offer automatically. One source of truth for the cart, the
  // checkout summary and the saved order, so they can never disagree.
  const cartOffer = useMemo(() => bestOfferFor(offers, cart), [offers, cart]);
  const cartSubtotal = useMemo(
    () => cart.reduce((a, i) => a + effectivePrice(i) * i.quantity, 0),
    [cart],
  );
  const freeUnitsFor = (item: CartItem) => cartOffer?.freeUnits?.[cartLineKey(item)] || 0;

  // Initial Load
  useEffect(() => {
    const initData = async () => {
      try {
        setIsLoading(true);
        // Each read must survive on its own. `orders` is locked down for anon
        // (401 permission denied), and a single rejected call inside this
        // Promise.all used to abort the whole load, leaving the storefront
        // with zero products even though they were saved.
        const safe = <T,>(label: string, load: () => Promise<T>, fallback: T): Promise<T> =>
          load().catch((e) => {
            console.warn(`[load] ${label} unavailable, continuing without it:`, e);
            return fallback;
          });

        // Orders, users, activity and audit logs are locked to a signed-in
        // admin. The public build must not request them at all.
        const adminSafe = <T,>(label: string, load: () => Promise<T>, fallback: T): Promise<T> =>
          ADMIN_ENABLED ? safe(label, load, fallback) : Promise.resolve(fallback);

        const [p, s, o, u, c, set, pb, dec, acts, audit] = await Promise.all([
          safe('products', () => dbProducts.getAll(), [] as Product[]),
          safe('sections', () => dbSections.getAll(), [] as HomepageSection[]),
          adminSafe('orders', () => dbOrders.getAll(), [] as Order[]),
          adminSafe('users', () => dbUsers.getAll(), [] as User[]),
          safe('coupons', () => dbCoupons.getAll(), [] as Coupon[]),
          safe('settings', () => dbSettings.get(), null as SiteSettings | null),
          safe('promo bar', () => dbPromoBar.get(), null as PromoBarSettings | null),
          safe('decorations', () => dbDecorations.getAll(), [] as FloatingDecoration[]),
          adminSafe('activity', () => dbActivity.getAll(), [] as UserActivity[]),
          adminSafe('audit logs', () => dbLogs.getAll(), [] as AdminLog[]),
        ]);

        setProducts(p);
        setSections(s);
        setOrders(o);
        setUsers(u);
        setCoupons(c);
        setActivity(acts);
        setLogs(audit);

        // Offers are optional: if the table has not been created yet the shop
        // must still load normally.
        try {
          setOffers(await dbOffers.getAll());
        } catch {
          setOffers([]);
        }

        // Provide defaults if DB is fresh
        if (!set || !set.brand_name || !set.theme || !set.seo || !set.features) {
          const healed = normalizeSettings(set);
          setSettings(healed);
          try {
            await dbSettings.update(healed);
          } catch (e) {
            console.warn('Settings heal skipped (session not admin yet):', e);
          }
        } else {
          setSettings(set);
        }

        if (!pb) {
          const defaultPromo: PromoBarSettings = { 
            id: '1',
            message_text: 'ASCEND TO POWER', 
            is_enabled: true, 
            background_color: 'black', 
            text_color: 'amber-500',
            scroll_speed: 15,
            repeat_text: true,
            position: 'top',
            scroll_enabled: true
          };
          await dbPromoBar.update(defaultPromo);
          setPromoBar(defaultPromo);
        } else {
          setPromoBar(pb);
        }
        
        if (!dec || dec.length === 0) {
          const newDec = await dbDecorations.add({
            is_enabled: true,
            image_url: 'https://images.unsplash.com/photo-1548102268-35619323da76?q=80&w=200&auto=format&fit=crop',
            position: 'top-right',
            offset_x: 5,
            offset_y: 5,
            size: 150,
            animation_enabled: true,
            animation_direction: 'swing',
            animation_speed: 3,
            movement_distance: 30,
            z_index: 999,
            click_url: '',
          });
          setDecorations([newDec]);
        } else {
          setDecorations(dec);
        }

        // Load cart from local storage
        const savedCart = localStorage.getItem('cart');
        if (savedCart) {
          try {
            setCart(JSON.parse(savedCart));
          } catch (e) {
            console.error("Failed to parse saved cart");
          }
        }

        setIsLoading(false);
      } catch (err: any) {
        console.error("Failed to load data from Supabase:", err);
        // Fallback to ensure app remains usable
        if (!settings) setSettings({ 
          brand_name: 'GYM PYRAMIDS', 
          logo_url: '', 
          global_size_guide_url: '', 
          contact_email: '', 
          currency: 'EGP',
          currency_symbol: 'EGP',
          tax_rate: 0,
          shipping_fee: 0,
          social_links: {},
          theme: {
            primary_color: '#f59e0b',
            accent_color: '#050505',
            font_family_display: 'Cinzel',
            font_family_sans: 'Outfit'
          },
          seo: {
            meta_title: 'Gym Pyramids | Legacy of Strength',
            meta_description: 'Premium supplements and performance gear.',
            keywords: ['gym', 'fitness', 'supplements']
          },
          features: {
            enable_cart: true,
            enable_registration: true,
            enable_reviews: false
          },
          categories: ['T-Shirts']
        });
        if (!promoBar) setPromoBar({ id: '1', message_text: 'ASCEND TO POWER', is_enabled: true, background_color: 'black', text_color: 'amber-500', scroll_speed: 15, repeat_text: true, position: 'top', scroll_enabled: true });
        setIsLoading(false);
      }
    };

    initData();

    // Supabase Auth only exists for the private admin dashboard. The public
    // storefront never opens an admin session or touches admin tables.
    if (!ADMIN_ENABLED) return;

    // Set up Supabase Auth listener (owner/admin session only)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      void applySession(session);
    });

    // Check initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      void applySession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Safety net: never leave the visitor stuck on "Connecting to the Archives..."
  // if the database is slow, offline, or a request hangs.
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading((loading) => {
        if (!loading) return loading;
        console.warn('[boot] archive is slow — starting with local defaults');
        return false;
      });
      setSettings((current) => current ?? normalizeSettings(null));
      setPromoBar((current) => current ?? DEFAULT_PROMO_BAR);
    }, 12000);

    return () => clearTimeout(timer);
  }, []);

  // Activity Tracking
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);

      // Log scroll depth occasionally
      if (window.scrollY % 500 === 0 && window.scrollY > 0) {
        const depth = Math.round((window.scrollY / (document.documentElement.scrollHeight - window.innerHeight)) * 100);
        logActivity('scroll_depth', window.location.pathname, { scroll_percentage: depth });
      }
    };

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.id || target.tagName === 'BUTTON') {
        logActivity('product_click', window.location.pathname, { element_id: target.id || target.innerText });
      }
    };

    window.addEventListener('scroll', handleScroll);
    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('click', handleClick);
    };
  }, []);

  // Log page view on view change
  useEffect(() => {
    logActivity('page_view', view);
  }, [view]);

  // Meta Pixel: opening a product is a ViewContent event.
  useEffect(() => {
    if (!selectedProduct) return;
    trackMeta('ViewContent', {
      content_ids: [selectedProduct.id],
      content_name: selectedProduct.name,
      content_type: 'product',
      value: effectivePrice(selectedProduct),
      currency: 'EGP',
    });
  }, [selectedProduct]);

  // Save cart to local storage (keep this local for performance)
  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(cart));
  }, [cart]);

  // Handlers
  const [fromShop, setFromShop] = useState(true);
  const addToCart = async (product: Product, size?: string, design?: ShirtDesign, color?: string) => {
    setCart(prev => {
      const designId = design?.id;
      const item = prev.find(i => i.id === product.id && i.selected_size === size && i.selected_color === color && i.design?.id === designId);
      if (item) return prev.map(i => (i.id === product.id && i.selected_size === size && i.selected_color === color && i.design?.id === designId) ? { ...i, quantity: i.quantity + 1 } : i);
      const cartItem: CartItem = { ...product, quantity: 1, selected_size: size, selected_color: color };
      if (design) cartItem.design = { id: design.id, name: design.name, color: design.color, image_url: design.image_url };
      return [...prev, cartItem];
    });
    logActivity('add_to_cart', view, { product_id: product.id });
    trackMeta('AddToCart', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value: effectivePrice(product),
      currency: 'EGP',
      quantity: 1,
    });
    showToast(`CLAIMED: ${product.name.toUpperCase()}`);
  };

  const startCheckout = () => {
    trackMeta('InitiateCheckout', {
      content_ids: cart.map((item) => item.id),
      content_type: 'product',
      value: cartSubtotal,
      currency: 'EGP',
      num_items: cart.reduce((sum, item) => sum + item.quantity, 0),
    });
    setView(ViewState.CHECKOUT);
  };

  const showToast = (message: string) => {
    setToast({ message, visible: true });
  };

  // New-order watch: while an admin is signed in, refresh orders every 20s.
  // Supabase only allows an authenticated admin to read orders, so this does
  // nothing on the public storefront.
  useEffect(() => {
    if (!isLoggedIn) return;
    const check = async () => {
      try {
        const fresh = await dbOrders.getAll();
        const known = new Set(orders.map((o) => o.id));
        const incoming = fresh.filter((o) => !known.has(o.id));
        if (incoming.length > 0) {
          setNewOrderCount((count) => count + incoming.length);
          showToast(`NEW ORDER${incoming.length > 1 ? 'S' : ''}: ${incoming.map((o) => o.customer_name || 'Customer').join(', ')}`);
        }
        setOrders(fresh);
      } catch (e) {
        console.warn('[orders] background refresh skipped:', e);
      }
    };
    const timer = setInterval(check, 20000);
    return () => clearInterval(timer);
  }, [isLoggedIn, orders]);

  // Orders, users, activity and audit logs are locked to a signed-in admin.
  // The first boot load happens as a visitor, so refresh them as soon as the
  // admin session is confirmed — otherwise those tabs stay empty until F5.
  useEffect(() => {
    if (!isLoggedIn) return;
    let cancelled = false;
    Promise.allSettled([
      dbOrders.getAll(),
      dbUsers.getAll(),
      dbLogs.getAll(),
      dbActivity.getAll(),
    ]).then(([ordersResult, usersResult, logsResult, activityResult]) => {
      if (cancelled) return;
      if (ordersResult.status === 'fulfilled') setOrders(ordersResult.value);
      if (usersResult.status === 'fulfilled') setUsers(usersResult.value);
      if (logsResult.status === 'fulfilled') setLogs(logsResult.value);
      if (activityResult.status === 'fulfilled') setActivity(activityResult.value);
    });
    return () => { cancelled = true; };
  }, [isLoggedIn]);

  const handleExportBackup = () => {
    const backup = {
      exported_at: new Date().toISOString(),
      settings, promoBar, products, sections, orders, users,
      coupons, offers, decorations, activity, logs,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gympyramids-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('BACKUP DOWNLOADED');
  };

  // Each owner can change only their OWN display name. It is saved to that
  // person's Supabase Auth account (and to the roles table when available),
  // so an admin can never edit an owner's name.
  const handleSaveOwnerName = async (name: string) => {
    if (adminRole !== 'owner') throw new Error('Only owners can change the owner name.');
    const clean = name.trim();
    if (!clean) throw new Error('Please enter a name.');
    const { error } = await supabase.auth.updateUser({ data: { display_name: clean } });
    if (error) throw error;
    if (rolesFromTable && adminEmail) {
      await supabase.from('admin_roles').update({ display_name: clean }).eq('email', adminEmail);
    }
    setAdminName(clean);
    setAdminRoles((rows) => rows.map((r) =>
      normalizeEmail(r.email) === normalizeEmail(adminEmail) ? { ...r, display_name: clean } : r
    ));
    showToast('OWNER NAME SAVED');
  };

  // Called by the owner panel after adding, promoting or removing someone.
  const handleRolesChanged = async () => {
    const { rows, fromTable } = await loadAdminRoles();
    setAdminRoles(rows);
    setRolesFromTable(fromTable);
    if (adminEmail) {
      const row = findAdminRow(adminEmail, rows);
      if (row) {
        setAdminRole(row.role);
        setAdminName(row.display_name || adminName);
      } else {
        setIsLoggedIn(false);
        await supabase.auth.signOut();
      }
    }
  };

  const handleNavigation = (targetView: ViewState, scrollTarget?: string) => {
    setView(targetView);
    setSelectedProduct(null);

    if (targetView === ViewState.STORE) {
      setTimeout(() => {
        if (scrollTarget) {
          const id = `category-${scrollTarget.toLowerCase().replace(/\s+/g, '-')}`;
          const el = document.getElementById(id);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
        }
        const shopEl = document.getElementById('shop-section');
        if (shopEl) {
          shopEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 100);
    } else if (targetView === ViewState.SHOP && scrollTarget) {
      setTimeout(() => {
        const id = `category-${scrollTarget.toLowerCase().replace(/\s+/g, '-')}`;
        const el = document.getElementById(id);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      }, 100);
    } else {
      window.scrollTo(0, 0);
    }
  };

  const handleAdminAction = async (action: string, entity: { type: string, id?: string }, details: string = '') => {
    await dbLogs.add('Admin', action, details, entity);
  };

  const onUpdateProducts = async (newProducts: Product[]) => {
    try {
      console.log("Starting product vault synchronization...", newProducts.length, "items");
      
      // Update local state immediately for snappy UI
      setProducts([...newProducts]);

      // 1. Identification
      const currentProducts = await dbProducts.getAll(); // Fresh fetch to be sure
      const currentIds = new Set(currentProducts.map(p => p.id));
      const newIds = new Set(newProducts.map(p => p.id));

      // 2. Perform Deletions
      const toDelete = currentProducts.filter(p => !newIds.has(p.id));
      for (const p of toDelete) {
        console.log("Sealing product in archives (deleting):", p.name);
        await dbProducts.delete(p.id);
      }

      // 3. Perform Adds and Updates
      for (const p of newProducts) {
        const existsInDb = currentIds.has(p.id);
        if (!existsInDb) {
          console.log("Forging new product (adding):", p.name);
          await dbProducts.add(p);
        } else {
          // Check if truly changed (optimization)
          const dbVersion = currentProducts.find(old => old.id === p.id);
          if (dbVersion && JSON.stringify(dbVersion) !== JSON.stringify(p)) {
              console.log("Refining product (updating):", p.name);
              await dbProducts.update(p.id, p);
          }
        }
      }

      await handleAdminAction('Vault Sync', { type: 'product' }, `Synchronized ${newProducts.length} items to the treasury.`);
      showToast("VAULT SYNCHRONIZED SUCCESSFULLY");
      
      // Force a slight state refresh to ensure everything is in sync
      const finalProducts = await dbProducts.getAll();
      setProducts(finalProducts);
      
    } catch (err: any) {
      console.error("Products sync failure:", err);
      const msg = err.message || "Unknown error from the void.";
      alert(`The Archive rejected these changes.\nError: ${msg}\nEnsure you have run the FINAL_SECURITY_FIX.sql in Supabase.`);
    }
  };

  if (isLoading || !settings || !promoBar) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-amber-500 font-display tracking-widest animate-pulse uppercase text-sm">Connecting to the Archives...</p>
        </div>
      </div>
    );
  }

  // An order has just been written to the database. Take over the whole screen
  // so the customer sees the order number and how to track it, instead of
  // silently dropping back into the shop where it looks like nothing happened.
  if (placedOrder) {
    return (
      <div className="min-h-screen bg-black" dir="rtl">
        <OrderConfirmation
          order={placedOrder}
          isSignedIn={Boolean(customer)}
          onTrackOrder={() => {
            setPlacedOrder(null);
            setView(ViewState.PROFILE);
            if (customer) void loadCustomerOrders(customer);
          }}
          onContinueShopping={() => setPlacedOrder(null)}
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#050505]">
      <PharaonicBackground />

      {/* 3D pyramid backdrop — remove this block and the ThreePyramidCanvas import to delete it. */}
      <div className="fixed inset-0 z-0 pointer-events-none opacity-40">
        <ThreePyramidCanvas className="w-full h-full" />
      </div>

      {view !== ViewState.ADMIN && view !== ViewState.CART && view !== ViewState.CHECKOUT && (
            <Navbar
              cartCount={cart.reduce((acc, i) => acc + i.quantity, 0)}
              categories={settings.categories ? settings.categories.filter((c) => c.toLowerCase() !== 'best sellers') : []}
              onCartClick={() => setView(ViewState.CART)}
              onHomeClick={() => handleNavigation(ViewState.STORE)}
              onShopClick={(cat) => handleNavigation(ViewState.SHOP, cat)}
              onBestSellersClick={() => handleNavigation(ViewState.BEST_SELLERS)}
              onNewArrivalsClick={() => handleNavigation(ViewState.NEW_ARRIVALS)}
              onSaleClick={() => handleNavigation(ViewState.SALE)}
              onAboutClick={() => handleNavigation(ViewState.ABOUT)}
              onContactClick={() => handleNavigation(ViewState.CONTACT)}
              onAdminClick={ADMIN_ENABLED ? () => setView(ViewState.ADMIN) : undefined}
              onTrackOrderClick={() => setView(ViewState.PROFILE)}
              isCustomerLoggedIn={!!customer}
            />
          )}

          {view !== ViewState.ADMIN && view !== ViewState.CART && view !== ViewState.CHECKOUT && (
            <PromoBar settings={promoBar} />
          )}

          <main className="relative z-10">
            {ADMIN_ENABLED && view === ViewState.ADMIN ? (
              !isLoggedIn ? (
                <AdminLogin onLoginSuccess={async () => {
                  const { data } = await supabase.auth.getSession();
                  const ok = await applySession(data.session);
                  if (ok) {
                    showToast("ACCESS GRANTED");
                  } else {
                    await supabase.auth.signOut();
                    showToast("ACCESS DENIED");
                  }
                }} />
              ) : (
                <AdminDashboard
                  products={products}
                  orders={orders}
                  users={users}
                  logs={logs}
                  activity={activity}
                  settings={settings!}
                  sections={sections}
                  promoBar={promoBar!}
                  decorations={decorations}
                  coupons={coupons}
                  offers={offers}
                  onUpdateOffers={setOffers}
                  onToast={showToast}
                  ownerName={adminName}
                  ownerIsOwner={adminRole === 'owner'}
                  onSaveOwnerName={handleSaveOwnerName}
                  adminRole={adminRole}
                  rolesFromTable={rolesFromTable}
                  adminRoles={adminRoles}
                  onRolesChanged={handleRolesChanged}
                  newOrderCount={newOrderCount}
                  onClearNewOrders={() => setNewOrderCount(0)}
                  onExportBackup={handleExportBackup}
                  onUpdateProducts={onUpdateProducts}
                  onUpdateOrders={async (o) => {
                    setOrders(o);
                    for (const order of o) await dbOrders.update(order.id, order);
                    await handleAdminAction('Order Modification', { type: 'order' }, 'Sacred transaction records updated.');
                  }}
                  onUpdateUsers={async (u) => {
                    setUsers(u);
                    await handleAdminAction('Titan Records Edit', { type: 'user' }, 'The registry has been altered.');
                  }}
                  onLogout={async () => {
                    await supabase.auth.signOut();
                    setIsLoggedIn(false);
                    setView(ViewState.STORE);
                    showToast("SANCTUARY SEALED");
                  }}
                  onUpdateSettings={async (s) => {
                    try {
                      await dbSettings.update(s);
                      setSettings(s);
                      await handleAdminAction('Site Protocol Change', { type: 'settings' }, 'Core identity artifacts updated.');
                      showToast("CORE PROTOCOLS UPDATED");
                    } catch (err: any) {
                      console.error("Settings update failed:", err);
                      const msg = err.message || "Unknown Error";
                      alert(`Divine failure: Could not save settings.\nError: ${msg}`);
                    }
                  }}
                  onUpdateSections={async (s) => {
                    setSections(s);
                    await handleAdminAction('CMS Architecture Update', { type: 'cms' }, 'Homepage layout re-orchestrated.');
                  }}
                  onUpdatePromo={async (p) => {
                    try {
                      await dbPromoBar.update(p);
                      setPromoBar(p);
                      await handleAdminAction('Promo Flux', { type: 'promo' }, 'Banner message redirected.');
                      showToast("PROMO TAPE RECONFIGURED");
                    } catch (err: any) {
                      console.error("Promo update failed:", err);
                      const msg = err.message || "Unknown Error";
                      alert(`Divine failure: Could not save promo banner.\nError: ${msg}`);
                    }
                  }}
                  onUpdateDecorations={async (d) => {
                    await dbDecorations.update(d);
                    const freshDecs = await dbDecorations.getAll();
                    setDecorations(freshDecs);
                    await handleAdminAction('Spectral Flux', { type: 'decoration' }, 'Seasonal ornaments re-configured.');
                  }}
                  onUpdateCoupons={setCoupons}
                />
              )
            ) : (view === ViewState.STORE || view === ViewState.SHOP || view === ViewState.BEST_SELLERS || view === ViewState.NEW_ARRIVALS || view === ViewState.SALE || view === ViewState.PRODUCT_DETAIL) ? (
              selectedProduct ? (
                <ProductDetails
                  product={selectedProduct}
                  initialColor={pendingColor}
                  onBack={() => {
                    setSelectedProduct(null);
                    setPendingColor('');
                    setView(ViewState.STORE);
                  }}
                  onAddToCart={addToCart}
                  allProducts={products}
                  onProductClick={(p, color) => {
                    setFromShop(false);
                    setPendingColor(color || '');
                    setSelectedProduct(p);
                  }}
                  settings={settings!}
                  allowDesign={fromShop}
                />
              ) : (
                <StoreFront
                  mode={view === ViewState.SHOP ? 'shop' : view === ViewState.BEST_SELLERS ? 'best-sellers' : view === ViewState.NEW_ARRIVALS ? 'new-arrivals' : view === ViewState.SALE ? 'sale' : 'home'}
                  products={products.filter(p => p.is_enabled)}
                  sections={sections}
                  reviews={settings?.reviews || []}
                  settings={settings}
                  onAddToCart={addToCart}
                  onProductClick={(p, color) => {
                    setFromShop(view === ViewState.SHOP);
                    setPendingColor(color || '');
                    setSelectedProduct(p);
                    setView(ViewState.PRODUCT_DETAIL);
                    window.scrollTo(0, 0);
                  }}
                  onNavigate={handleNavigation}
                />
              )
            ) : view === ViewState.CHECKOUT ? (
              <Checkout
                cart={cart}
                total={cartSubtotal}
                offerSavings={cartOffer?.savings || 0}
                offerLabel={cartOffer?.label || ''}
                freeUnits={cartOffer?.freeUnits || {}}
                account={customer}
                onBack={() => setView(ViewState.CART)}
                onSubmit={async (details) => {
                  // Persist first. Nothing else (cart clear, redirect, stock)
                  // happens until the order genuinely exists in the database.
                  let newOrder: Order;
                  try {
                    newOrder = await dbOrders.place({
                      customer: {
                        full_name: details.fullName,
                        email: details.email,
                        phone: details.phone,
                        address: details.address,
                        street: details.street,
                        building: details.building,
                        floor: details.floor,
                        landmark: details.landmark,
                        shipping_governorate: details.location.governorateName,
                        shipping_governorate_id: details.location.governorateId,
                        shipping_center: details.location.centerName,
                        shipping_center_id: details.location.centerId,
                        shipping_area: details.location.areaName,
                        shipping_area_id: details.location.areaId,
                      },
                      // Only ids, quantities and choices. Every price, the offer
                      // and the total are recalculated by the database, so a
                      // customer editing this request cannot change what they
                      // are charged.
                      items: cart.map(item => ({
                        product_id: item.id,
                        quantity: item.quantity,
                        selected_size: item.selected_size,
                        selected_color: item.selected_color,
                        design_name: item.design?.name,
                      })),
                      coupon: details.coupon ? { code: details.coupon.code } : null,
                    });
                  } catch (err: any) {
                    const msg = String(err?.message || err || '');
                    if (/function public\.gp_place_order|schema cache|PGRST202|42883/i.test(msg)) {
                      throw new Error('The database cannot create orders yet. Run supabase/migrations/manual/FIX_ORDER_FUNCTION.sql in the Supabase SQL editor, then try again.');
                    }
                    if (/gp:location_required/i.test(msg)) {
                      throw new Error('Please choose your delivery location.');
                    }
                    if (/gp:bad_phone/i.test(msg)) {
                      throw new Error('Please enter a valid Egyptian mobile number (11 digits, starting 01).');
                    }
                    if (/gp:empty_cart/i.test(msg)) {
                      throw new Error('Your cart is empty.');
                    }
                    if (/gp:unknown_product|gp:bad_item|gp:bad_quantity/i.test(msg)) {
                      throw new Error('One of the items in your cart is no longer available. Please review your cart.');
                    }
                    throw new Error(`Your order could not be saved: ${msg || 'unknown database error'}`);
                  }

                  setOrders(prev => [newOrder, ...prev]);
                  setCart([]);
                  // Show the confirmation instead of dropping the customer back
                  // into the shop with no feedback, which looked like nothing
                  // had happened even though the order was saved.
                  setPlacedOrder(newOrder);
                  trackMeta('Purchase', {
                    content_ids: newOrder.items.map((item) => item.product_id),
                    content_type: 'product',
                    value: newOrder.total,
                    currency: 'EGP',
                    num_items: newOrder.items.reduce((sum, item) => sum + item.quantity, 0),
                    order_id: newOrder.id,
                  });
                  setView(ViewState.STORE);

                  // If the customer is already signed in with this phone number,
                  // pull their order list back from the database so the new order
                  // is the one they see when they open tracking.
                  if (customer?.token) void loadCustomerOrders(customer);

                  // The order is saved, so the rest must never make the customer
                  // think it failed - log and carry on instead of throwing.
                  try {
                    await handleAdminAction('Order Created', { type: 'order', id: newOrder.id }, `Pieces claimed: ${newOrder.items.reduce((a, i) => a + i.quantity, 0)}`);
                  } catch { /* admin log is best-effort */ }
                  const updatedProducts = products.map(p => {
                    const soldQty = newOrder.items.filter(i => i.product_id === p.id).reduce((a, i) => a + i.quantity, 0);
                    return soldQty > 0 ? { ...p, units_sold: (p.units_sold || 0) + soldQty } : p;
                  });
                  if (JSON.stringify(updatedProducts) !== JSON.stringify(products)) {
                    setProducts(updatedProducts);
                    for (const p of updatedProducts) {
                      const soldQty = newOrder.items.filter(i => i.product_id === p.id).reduce((a, i) => a + i.quantity, 0);
                      if (soldQty > 0) await dbProducts.update(p.id, { units_sold: p.units_sold });
                    }
                  }
                  // Decrement stock on purchase: per-product for Best Sellers /
                  // New Arrivals, global Shirt Sizes stock for everything else.
                  let nextSettings = settings;
                  let nextProducts = updatedProducts;
                  for (const item of newOrder.items) {
                    const product = products.find(p => p.id === item.product_id);
                    if (!product) continue;
                    if (product.category === 'Best Sellers' || product.category === 'New Arrivals') {
                      const dec = decrementProductStock(product, item.selected_size, item.selected_color, item.quantity);
                      nextProducts = nextProducts.map(p => p.id === product.id ? dec : p);
                    } else if (nextSettings) {
                      const sleeve = productSleeve(product);
                      nextSettings = decrementShirtStock(nextSettings, sleeve, item.selected_size, item.selected_color, item.quantity) || nextSettings;
                    }
                  }
                  try {
                    if (nextSettings && settings && JSON.stringify(nextSettings) !== JSON.stringify(settings)) {
                      setSettings(nextSettings);
                      await dbSettings.update(nextSettings);
                    }
                    if (products && JSON.stringify(nextProducts) !== JSON.stringify(updatedProducts)) {
                      setProducts(nextProducts);
                      for (const p of nextProducts) {
                        const soldQty = newOrder.items.filter(i => i.product_id === p.id).reduce((a, i) => a + i.quantity, 0);
                        if (soldQty > 0) await dbProducts.update(p.id, {
                          stock_quantity: perProductTotal(p),
                          color_stocks: p.color_stocks,
                          color_size_stocks: p.color_size_stocks,
                          size_stocks: p.size_stocks,
                          is_out_of_stock: perProductTotal(p) <= 0
                        });
                      }
                    }
                    logActivity('purchase', 'checkout', { total: newOrder.total });
                  } catch (err) {
                    // The order exists; stock/log drift is worth surfacing to the
                    // shop but must not look like a failed checkout.
                    console.error('Order saved but post-save bookkeeping failed:', err);
                    showToast('ORDER PLACED - STOCK SYNC NEEDED');
                  }
                }}
              />
            ) : view === ViewState.ABOUT ? (
              <AboutPage />
            ) : view === ViewState.CONTACT ? (
              <ContactPage />
            ) : view === ViewState.PROFILE ? (
              <CustomerPortal
                account={customer}
                orders={customerOrders}
                onLogin={handleCustomerLogin}
                onSignup={handleCustomerSignup}
                onLogout={handleCustomerLogout}
                canModifyOrder={canCustomerModifyOrder}
                onUpdateOrder={handleUpdateCustomerOrder}
                onDeleteOrder={handleDeleteCustomerOrder}
                onContinueShopping={() => handleNavigation(ViewState.STORE)}
              />
            ) : view === ViewState.CART ? (
              <Cart
                items={cart}
                offers={offers}
                onUpdateQuantity={(id, delta) => {
                  setCart(prev => prev.map(item =>
                    item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item
                  ));
                }}
                onRemove={(id) => setCart(prev => prev.filter(item => item.id !== id))}
                onCheckout={startCheckout}
                onClose={() => setView(ViewState.STORE)}
              />
            ) : null}
          </main>

          <AncientToast
            message={toast.message}
            isVisible={toast.visible}
            onClose={() => setToast({ ...toast, visible: false })}
          />

          <FloatingLayer decorations={decorations} />
    </div>
  );
};

export default App;