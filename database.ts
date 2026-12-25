import { supabase } from './lib/supabase';
import {
    Product,
    Order,
    User,
    HomepageSection,
    PromoBarSettings,
    FloatingDecoration,
    UserActivity,
    AdminLog,
    SiteSettings,
    Coupon,
    Offer
} from './types';

// --- Password hashing (PBKDF2 via Web Crypto) ---
const hexOf = (b: Uint8Array) => Array.from(b).map(x => x.toString(16).padStart(2, '0')).join('');

const pbkdf2Hex = async (password: string, salt: Uint8Array): Promise<string> => {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        enc.encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
        keyMaterial,
        256
    );
    return hexOf(new Uint8Array(bits));
};

/** Sign up only: a fresh salt per account, so two people with the same password do not match. */
export const hashPassword = async (password: string): Promise<string> => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    return `${hexOf(salt)}:${await pbkdf2Hex(password, salt)}`;
};

/**
 * Log in only.
 *
 * hashPassword salts randomly, so calling it at log in produces a different
 * digest every time and the database - which compares the stored string with
 * the sent string - can never match. The account's own salt has to be reused,
 * so it is fetched first and the password re-derived with that exact salt.
 *
 * Returns null when the database cannot tell us the salt, which leaves the
 * caller to decide what to say rather than silently failing to log in.
 */
export const hashPasswordForLogin = async (password: string, identifier: string): Promise<string | null> => {
    try {
        const { data, error } = await supabase.rpc('gp_customer_salt', { p_identifier: identifier });
        if (error) return null;
        const salt = String(data || '').split(':')[0];
        if (!/^[0-9a-f]{32}$/i.test(salt)) return null;
        const bytes = new Uint8Array(salt.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
        return `${salt}:${await pbkdf2Hex(password, bytes)}`;
    } catch {
        return null;
    }
};

// Passwords are hashed in the browser and checked in the database
// (see gp_customer_login), so no hash is ever downloaded and there is
// deliberately no client-side verifyPassword helper here.

// Normalize phone numbers for matching (strip non-digits, drop leading 00/+)
export const normalizePhone = (v: string): string => v.replace(/[^0-9]/g, '').replace(/^00/, '');

// Helper to handle Supabase errors
const handleResponse = (response: any) => {
    if (response.error) {
        console.error('Supabase Error:', response.error);
        throw response.error;
    }
    return response.data;
};

// --- Storage Logic (Images) ---
export const dbStorage = {
    // Uploads anything the browser can play back, not only pictures. The content
    // type is passed along explicitly, because without it a video is stored as
    // an unknown blob and the site then refuses to play it.
    uploadFile: async (file: File, folder: string = 'general', contentType?: string): Promise<string> => {
        try {
            const type = contentType || file.type || 'application/octet-stream';
            const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
            const path = `${folder}/${Date.now()}_${safeName}`;

            const { data, error } = await supabase.storage
                .from('images')
                .upload(path, file, { contentType: type, upsert: false });

            if (error) {
                console.error('Supabase Storage Error:', error);
                // Storage turns away anything the bucket was not set up to take.
                // Say so plainly, because "row-level security policy" or a bare
                // "invalid mime type" tells the admin nothing about what to fix.
                if (/mime|content.?type|not allowed/i.test(error.message)) {
                    throw new Error(
                        'The file type was refused by storage. In Supabase, open Storage, click the "images" bucket, and add the file type to "Allowed MIME types".'
                    );
                }
                if (/row-level security/i.test(error.message)) {
                    throw new Error('Upload refused. You must be signed in as admin to upload.');
                }
                if (/exceeded the maximum allowed size|413|payload too large/i.test(error.message)) {
                    throw new Error('That file is too large for storage. Please use a smaller one.');
                }
                throw error;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('images')
                .getPublicUrl(data.path);

            return publicUrl;
        } catch (error: any) {
            console.error('Upload process failed:', error);
            throw error;
        }
    },

    uploadImage: async (file: File | string, folder: string = 'general'): Promise<string> => {
        try {
            let blob: Blob;
            let fileName: string;

            if (typeof file === 'string') {
                // It's likely a base64 string
                const response = await fetch(file);
                blob = await response.blob();
                const extension = blob.type.split('/')[1] || 'png';
                fileName = `${folder}/uploaded_${Date.now()}.${extension}`;
            } else {
                blob = file;
                fileName = `${folder}/${Date.now()}_${file.name}`;
            }

            const { data, error } = await supabase.storage
                .from('images')
                .upload(fileName, blob);

            if (error) {
                console.error('Supabase Storage Error:', error);
                throw error;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('images')
                .getPublicUrl(data.path);

            return publicUrl;
        } catch (error: any) {
            console.error('Upload process failed:', error);
            throw error;
        }
    }
};

// --- Database Logic (Async) ---

/**
 * Inserts a row WITHOUT asking PostgREST to return it.
 *
 * The anon role cannot read rows back (the RLS policies only allow writes), so
 * `.insert().select()` comes back as HTTP 401 "new row violates row-level
 * security policy" - even though the row was actually written. Callers were
 * therefore always told their insert failed while the row existed in the table,
 * which is why orders appeared to do nothing when they were placed.
 *
 * Ids are generated here (client-side) so the caller still gets a complete
 * object back without a round trip.
 */
const insertRow = async <T>(table: string, row: object = {}): Promise<T> => {
    const source = row as Record<string, unknown>;
    const withId = { ...source, id: (source.id as string) ?? crypto.randomUUID() };
    const { error } = await supabase.from(table).insert([withId]);
    if (error) throw error;
    return withId as T;
};

export const dbProducts = {
    getAll: async (): Promise<Product[]> => {
        const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return data as Product[];
    },
    add: async (product: Omit<Product, 'id'>) => insertRow<Product>('products', product),
    update: async (id: string, updates: Partial<Product>) => {
        const { error } = await supabase.from('products').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) throw error;
    },
    bulkUpdate: async (ids: string[], updates: Partial<Product>) => {
        const { error } = await supabase.from('products').update(updates).in('id', ids);
        if (error) throw error;
    }
};

/**
 * Turns a database error from the order function into something readable.
 *
 * The message that matters here is gen_random_bytes. That function belongs to a
 * Postgres extension the host may not have loaded, so an older version of
 * gp_place_order fails the moment it tries to mint the tracking token, and the
 * customer sees a raw database name. FIX_ORDER_FUNCTION.sql rebuilds that one
 * function using built-in functions instead, so running that file is the fix.
 */
const orderError = (err: any): Error => {
    const raw = String(err?.message || err || '');
    if (/gen_random_bytes|gen_random_uuid|schema cache|does not exist|PGRST204|42883/i.test(raw)) {
        return new Error(
            'The order function is out of date. Run supabase/migrations/manual/FIX_ORDER_FUNCTION.sql in the Supabase SQL editor.'
        );
    }
    if (/gp:empty_cart/.test(raw))
        return new Error('Your cart is empty.');
    return new Error(raw || 'Your order could not be saved.');
};

export const dbOrders = {
    getAll: async (): Promise<Order[]> => {
        const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return data as Order[];
    },
    add: async (order: Omit<Order, 'id'>) => {
        const orderId = `GP-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
        return insertRow<Order>('orders', { ...order, id: orderId });
    },
    /**
     * The only way a visitor can create an order.
     *
     * The orders table is locked down so no visitor can read the customer
     * list, which also blocks a plain insert with the public anon key. Rather
     * than reopening the table - which would let anyone write their own total
     * or mark their own order delivered - the database rebuilds the whole
     * order in gp_place_order: prices come from products, the best live offer
     * is chosen there, and the total is calculated there. We send the cart
     * and the address, never a price.
     */
    place: async (input: {
        customer: Record<string, string | undefined>;
        items: { product_id: string; quantity: number; selected_size?: string; selected_color?: string; design_name?: string }[];
        coupon?: { code: string } | null;
    }): Promise<Order> => {
        const { data, error } = await supabase.rpc('gp_place_order', {
            p_customer: input.customer,
            p_items: input.items,
            p_coupon: input.coupon ?? null,
        });
        if (error) throw orderError(error);
        if (!data) throw new Error('The database did not return the saved order.');
        return data as Order;
    },
    update: async (id: string, updates: Partial<Order>) => {
        const { error } = await supabase.from('orders').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('orders').delete().eq('id', id);
        if (error) throw error;
    }
};

export const dbOffers = {
    getAll: async (): Promise<Offer[]> => {
        const { data, error } = await supabase.from('offers').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return (data as Offer[]) || [];
    },
    add: async (offer: Omit<Offer, 'id' | 'created_at' | 'used_count'>) =>
        insertRow<Offer>('offers', { used_count: 0, ...offer } as any),
    update: async (id: string, updates: Partial<Offer>) => {
        const { error } = await supabase.from('offers').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('offers').delete().eq('id', id);
        if (error) throw error;
    }
};

export const dbCoupons = {
    getAll: async (): Promise<Coupon[]> => {
        const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return data as Coupon[];
    },
    add: async (coupon: Omit<Coupon, 'id' | 'created_at' | 'usage_count'>) => insertRow<Coupon>('coupons', coupon),
    update: async (id: string, updates: Partial<Coupon>) => {
        const { error } = await supabase.from('coupons').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('coupons').delete().eq('id', id);
        if (error) throw error;
    },
    validate: async (code: string, amount: number): Promise<{ valid: boolean; coupon?: Coupon; error?: string }> => {
        const { data: coupon, error } = await supabase.from('coupons').select('*').eq('code', code).eq('is_active', true).maybeSingle();
        if (error) return { valid: false, error: 'Database error' };
        if (!coupon) return { valid: false, error: 'Invalid decree' };
        if (coupon.expiry_date && new Date(coupon.expiry_date) < new Date()) return { valid: false, error: 'Decree has expired' };
        if (amount < coupon.min_order_amount) return { valid: false, error: `Minimum tribute of EGP ${coupon.min_order_amount} required` };
        return { valid: true, coupon: coupon as Coupon };
    }
};

export const dbDecorations = {
    getAll: async (): Promise<FloatingDecoration[]> => {
        const { data, error } = await supabase.from('decorations').select('*');
        if (error) throw error;
        return data as FloatingDecoration[];
    },
    add: async (dec: Omit<FloatingDecoration, 'id' | 'created_at' | 'updated_at'>) => insertRow<FloatingDecoration>('decorations', dec),
    update: async (id_or_array: string | FloatingDecoration[], updates?: Partial<FloatingDecoration>) => {
        if (Array.isArray(id_or_array)) {
            for (const dec of id_or_array) {
                const { id, ...rest } = dec;
                await supabase.from('decorations').update(rest).eq('id', id);
            }
        } else if (updates) {
            const { error } = await supabase.from('decorations').update(updates).eq('id', id_or_array);
            if (error) throw error;
        }
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('decorations').delete().eq('id', id);
        if (error) throw error;
    }
};

// For settings and promo bar, we'll use a specific table or just local for now if they are simple
// But let's create a settings table for true persistence
export const dbSettings = {
    get: async (): Promise<SiteSettings | null> => {
        const { data, error } = await supabase.from('settings').select('*').limit(1).maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        return data ? (data.config as SiteSettings) : null;
    },
    update: async (settings: SiteSettings) => {
        // Merge into whatever is already stored instead of replacing it. The
        // admin screens each own a slice of the settings, so a save from one
        // screen must never delete the keys another screen owns. Losing
        // shirt_sizes / shirt_stocks this way is what emptied the shop of stock.
        const current = await dbSettings.get();
        const merged = { ...(current || {}), ...(settings || {}) } as SiteSettings;
        const { error } = await supabase.from('settings').upsert({ id: 1, config: merged });
        if (error) {
            console.error("Supabase settings update error:", error);
            throw error;
        }
        console.log("Settings saved successfully.");
        return merged;
    }
};

export const dbPromoBar = {
    get: async (): Promise<PromoBarSettings | null> => {
        const { data, error } = await supabase.from('promo_bar').select('*').limit(1).maybeSingle();
        if (error && error.code !== 'PGRST116') throw error;
        return data ? (data.config as PromoBarSettings) : null;
    },
    update: async (settings: PromoBarSettings) => {
        console.log("Saving promo bar to Supabase...", settings);
        const { error } = await supabase.from('promo_bar').upsert({ id: 1, config: settings });
        if (error) {
            console.error("Supabase promo bar update error:", error);
            throw error;
        }
        console.log("Promo bar saved successfully.");
    }
};

// The admin Users & Roles page used to read the old empty `users` table.
// Real customers live in `customer_accounts`, which is locked to signed-in
// admins. Read only the safe columns — never the password hash or tracking
// token — and fall back to the old table until FIX_USERS_ROLES.sql is run.
type CustomerListRow = {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    role?: string | null;
    status?: string | null;
    created_at: string;
    last_login?: string | null;
};

const customerToUser = (row: CustomerListRow): User => ({
    id: row.id,
    name: row.name,
    email: row.email || row.phone || '',
    role: (row.role === 'admin' || row.role === 'editor' || row.role === 'manager' ? row.role : 'customer') as User['role'],
    status: (row.status === 'banned' || row.status === 'pending' ? row.status : 'active') as User['status'],
    created_at: row.created_at,
    last_login: row.last_login ?? undefined,
});

export const dbUsers = {
    getAll: async (): Promise<User[]> => {
        const { data, error } = await supabase
            .from('customer_accounts')
            .select('id,name,phone,email,role,status,created_at,last_login')
            .order('created_at', { ascending: false });
        if (!error) return (data ?? []).map((row) => customerToUser(row as CustomerListRow));

        const { data: legacy, error: legacyError } = await supabase.from('users').select('*');
        if (legacyError) throw legacyError;
        return legacy as User[];
    },
    add: async (user: Omit<User, 'id'>) => insertRow<User>('users', user),
    update: async (id: string, updates: Partial<User>) => {
        const customerUpdates: Record<string, unknown> = {};
        if (updates.name !== undefined) customerUpdates.name = updates.name;
        if (updates.role !== undefined) customerUpdates.role = updates.role;
        if (updates.status !== undefined) customerUpdates.status = updates.status;

        if (Object.keys(customerUpdates).length > 0) {
            const { error } = await supabase.from('customer_accounts').update(customerUpdates).eq('id', id);
            if (!error) return;
        }
        const { error } = await supabase.from('users').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const removed = await supabase.from('customer_accounts').delete().eq('id', id);
        if (!removed.error) return;
        const { error } = await supabase.from('users').delete().eq('id', id);
        if (error) throw error;
    }
};

export const dbSections = {
    getAll: async (): Promise<HomepageSection[]> => {
        const { data, error } = await supabase.from('sections').select('*').order('sort_order', { ascending: true });
        if (error) throw error;
        return data as HomepageSection[];
    },
    add: async (section: Omit<HomepageSection, 'id'>) => insertRow<HomepageSection>('sections', section),
    update: async (id: string, updates: Partial<HomepageSection>) => {
        const { error } = await supabase.from('sections').update(updates).eq('id', id);
        if (error) throw error;
    },
    delete: async (id: string) => {
        const { error } = await supabase.from('sections').delete().eq('id', id);
        if (error) throw error;
    }
};

export const dbActivity = {
    getAll: async (): Promise<UserActivity[]> => {
        const { data, error } = await supabase.from('activity_logs').select('*').order('timestamp', { ascending: false }).limit(100);
        if (error) throw error;
        return data as UserActivity[];
    },
    log: async (type: UserActivity['type'], path: string, metadata: any = {}) => {
        const log = {
            type,
            path,
            metadata,
            device: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown'
        };
        await supabase.from('activity_logs').insert([log]);
    }
};

export const dbLogs = {
    getAll: async (): Promise<AdminLog[]> => {
        const { data, error } = await supabase.from('admin_logs').select('*').order('timestamp', { ascending: false }).limit(100);
        if (error) throw error;
        return data as AdminLog[];
    },
    add: async (adminName: string, action: string, details: string = '', entity: { type: string, id?: string } = { type: 'system' }) => {
        const log = {
            admin_name: adminName,
            action,
            entity_type: entity.type,
            entity_id: entity.id,
            details
        };
        await supabase.from('admin_logs').insert([log]);
    }
};

// --- Customer accounts (phone + password, no email) ---
//
// These go through Postgres functions rather than reading the table directly.
// The orders table is intentionally not readable with the anon key ("Public
// Read Orders" is USING (false)), so the database hands each customer back
// only their own rows, after checking the phone number AND the private
// tracking token that was issued at sign-up.
export interface CustomerIdentity {
    id: string;
    name: string;
    email: string;
    phone: string;
    /** Secret issued by the database at sign-up/first log-in. */
    token: string;
}

// Turns the function's "gp:something" errors into something a customer can read.
const customerError = (err: any): Error => {
    const raw = String(err?.message || err || '');
    if (/gp:phone_taken/.test(raw))
        return new Error('An account with this phone number already exists. Please log in.');
    if (/gp:email_taken/.test(raw))
        return new Error('An account with this email already exists. Please log in.');
    if (/gp:invalid_email/.test(raw))
        return new Error('Please enter a valid email address.');
    if (/gp:invalid_credentials/.test(raw))
        return new Error('Wrong email or phone number, or the password is incorrect. Please try again.');
    if (/gp:not_signed_in/.test(raw))
        return new Error('Your session has expired. Please log in again.');
    if (/gp:window_closed/.test(raw))
        return new Error('This order can no longer be changed - the 24 hour window has passed.');
    if (/gp:order_locked/.test(raw))
        return new Error('This order can no longer be changed because it is already ' + (raw.includes('cancelled') ? 'cancelled.' : 'delivered.'));
    if (/gp:not_your_order/.test(raw))
        return new Error('You can only change your own orders.');
    if (/gp:no_such_order/.test(raw))
        return new Error('Order not found.');
    if (/gp:invalid_phone/.test(raw))
        return new Error('Please enter a valid phone number.');
    if (/gp:invalid_name/.test(raw))
        return new Error('Please enter your name.');
    if (/gp:weak_password/.test(raw))
        return new Error('Please choose a longer password.');
    // The most common cause by far: the SQL migration has not been run yet.
    // The email work added arguments to these two functions, so an older
    // database reports a missing function rather than anything about email,
    // and it needs the newer file rather than the original migration.
    if (/gp_customer_signup|gp_customer_login/.test(raw)) {
        return new Error('Sign up and log in need a small database update. Run supabase/migrations/manual/FIX_ALL_DATABASE.sql in the Supabase SQL editor.');
    }
    if (/does not exist|schema cache|PGRST204|42703|404|not found/i.test(raw)) {
        return new Error('The database is not set up yet. Run supabase/migrations/20260927_order_location_hierarchy.sql in the Supabase SQL editor.');
    }
    return new Error(raw || 'Something went wrong. Please try again.');
};

/**
 * True when the database does not have that function in the shape the app is
 * asking for. PostgREST reports this in a few different ways depending on
 * whether the name is unknown entirely or exists with a different argument
 * list, so both are matched.
 */
const isMissingFunction = (err: any, name: string): boolean => {
    const msg = String(err?.message || '');
    return (
        (new RegExp(`Could not find the function[^\\n]*${name}`, 'i').test(msg) ||
            new RegExp(`function[^\\n]*${name}`, 'i').test(msg)) &&
        /PGRST202|PGRST204|schema cache|does not exist/i.test(msg)
    );
};

export const dbCustomers = {
    signup: async (name: string, email: string, phone: string, password: string): Promise<CustomerIdentity> => {
        const password_hash = await hashPassword(password);
        const { data, error } = await supabase.rpc('gp_customer_signup', {
            p_name: name,
            p_email: email,
            p_phone: phone,
            p_password_hash: password_hash
        });
        if (error) {
            // The database may still hold the older three argument version, which
            // has no email column. Falling back keeps sign up working straight
            // away, and the email is stored as soon as the newer file is run.
            if (isMissingFunction(error, 'gp_customer_signup')) {
                const old = await supabase.rpc('gp_customer_signup', {
                    p_name: name,
                    p_phone: phone,
                    p_password_hash: password_hash
                });
                if (!old.error) {
                    const row = (Array.isArray(old.data) ? old.data[0] : old.data) as any;
                    return { id: row.id, name: row.name, email: '', phone: row.phone, token: row.track_token };
                }
                throw customerError(old.error);
            }
            throw customerError(error);
        }
        const row = (Array.isArray(data) ? data[0] : data) as any;
        return { id: row.id, name: row.name, email: row.email || '', phone: row.phone, token: row.track_token };
    },

    /**
     * `identifier` is the customer's email address or their phone number -
     * whichever they type is matched, so neither is a trap.
     */
    login: async (identifier: string, password: string): Promise<CustomerIdentity> => {
        // The account's own salt must be reused, otherwise the digest differs
        // from the stored one and the database rejects a correct password.
        const password_hash = await hashPasswordForLogin(password, identifier);
        if (!password_hash) {
            throw new Error('Logging in needs one small database update. Run supabase/migrations/manual/FIX_LOGIN_SALT.sql in the Supabase SQL editor.');
        }
        const { data, error } = await supabase.rpc('gp_customer_login', {
            p_identifier: identifier,
            p_password_hash: password_hash
        });
        if (error) {
            // Same fallback as sign up: the older function takes a phone number
            // rather than an identifier, so an email typed into the box is
            // retried as a phone number and the customer gets a clear message.
            if (isMissingFunction(error, 'gp_customer_login')) {
                const old = await supabase.rpc('gp_customer_login', {
                    p_phone: identifier,
                    p_password_hash: password_hash
                });
                if (!old.error) {
                    const row = (Array.isArray(old.data) ? old.data[0] : old.data) as any;
                    return { id: row.id, name: row.name, email: '', phone: row.phone, token: row.track_token };
                }
                if (identifier.includes('@')) {
                    throw new Error('Log in with your phone number for now, or run FIX_ALL_DATABASE.sql to switch to email.');
                }
                throw customerError(old.error);
            }
            throw customerError(error);
        }
        const row = (Array.isArray(data) ? data[0] : data) as any;
        return { id: row.id, name: row.name, email: row.email || '', phone: row.phone, token: row.track_token };
    },

    /** Order tracking: this customer's orders, newest first, straight from the database. */
    myOrders: async (phone: string, token: string): Promise<Order[]> => {
        const { data, error } = await supabase.rpc('gp_customer_my_orders', {
            p_phone: phone,
            p_token: token
        });
        if (error) throw customerError(error);
        return ((data as any[]) || []).map(r => r as Order);
    },

    /** Edits the delivery details of one of this customer's orders. */
    updateOrder: async (orderId: string, phone: string, token: string, patch: Record<string, unknown>): Promise<Order> => {
        const { data, error } = await supabase.rpc('gp_customer_update_order', {
            p_order_id: orderId,
            p_phone: phone,
            p_token: token,
            p_patch: patch
        });
        if (error) throw customerError(error);
        const row = (Array.isArray(data) ? data[0] : data) as any;
        return row as Order;
    },

    /** Cancels one of this customer's orders and returns the deleted row. */
    deleteOrder: async (orderId: string, phone: string, token: string): Promise<Order> => {
        const { data, error } = await supabase.rpc('gp_customer_delete_order', {
            p_order_id: orderId,
            p_phone: phone,
            p_token: token
        });
        if (error) throw customerError(error);
        const row = (Array.isArray(data) ? data[0] : data) as any;
        return row as Order;
    }
};
