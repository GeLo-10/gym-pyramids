import React, { useState, useMemo, useEffect } from 'react';
import {
    LayoutDashboard,
    Package,
    ShoppingCart,
    Users,
    Settings,
    Activity,
    Shield,
    Eye,
    LogOut,
    Menu,
    X,
    Search,
    Plus,
    TrendingUp,
    ArrowUpRight,
    ArrowDownRight,
    Zap,
    Tag,
    Star,
    Palette,
    Shirt,
    Gift,
    Download,
    Bell,
    ExternalLink,
    Crown,
    Trash2
} from 'lucide-react';
import {
    Product,
    Order,
    User,
    AdminLog,
    UserActivity,
    PromoBarSettings,
    FloatingDecoration,
    SiteSettings,
    HomepageSection,
    Coupon,
    Offer
} from '../types';

import ProductManager from './admin/ProductManager';
import CMSManager from './admin/CMSManager';
import AnalyticsManager from './admin/AnalyticsManager';
import UserManager from './admin/UserManager';
import OrderManager from './admin/OrderManager';
import SettingsManager from './admin/SettingsManager';
import LogViewer from './admin/LogViewer';
import DecorationManager from './admin/DecorationManager';
import CouponManager from './admin/CouponManager';
import SaleManager from './admin/SaleManager';
import OfferManager from './admin/OfferManager';
import ReviewManager from './admin/ReviewManager';
import PrintedWorkManager from './admin/PrintedWorkManager';
import DesignManager from './admin/DesignManager';
import ShirtSizesManager from './admin/ShirtSizesManager';
import { dbCoupons } from '../database';
import { totalProductStock } from '../lib/shirtStock';
import { AdminRole, AdminRoleRow, normalizeEmail } from '../lib/adminAccess';
import { addAdminRole, removeAdminRole, setAdminRole } from '../lib/adminRoles';

interface StatCardProps {
    label: string;
    value: string;
    trend: string;
    positive: boolean;
    icon: any;
    warning?: boolean;
}

const StatCard: React.FC<StatCardProps> = ({ label, value, trend, positive, icon: Icon, warning }) => (
    <div className={`bg-zinc-950 border rounded-3xl p-6 hover:translate-y-[-4px] transition-all duration-300 ${warning ? 'border-red-500/20' : 'border-zinc-900'}`}>
        <div className="flex items-start justify-between mb-4">
            <div className={`p-3 rounded-2xl ${warning ? 'bg-red-500/10 text-red-500' : 'bg-zinc-900 text-amber-500'}`}>
                <Icon size={20} />
            </div>
            <div className={`flex items-center gap-1 text-[10px] font-black uppercase tracking-widest ${positive ? 'text-green-500' : 'text-red-500'}`}>
                <div className="flex items-center gap-1">
                    {trend.includes('%') && (positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />)}
                    {trend}
                </div>
            </div>
        </div>
        <div>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1">{label}</p>
            <p className="text-3xl font-display font-black tracking-tighter">{value}</p>
        </div>
    </div>
);

// Shown in Settings only to owners. Each owner edits their own name, which is
// saved to their own Supabase Auth account — admins cannot touch it.
const OwnerNameCard: React.FC<{ name: string; onSave: (name: string) => Promise<void> }> = ({ name, onSave }) => {
    const [value, setValue] = useState(name);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);

    useEffect(() => setValue(name), [name]);

    const save = async () => {
        setSaving(true);
        setMessage(null);
        try {
            await onSave(value);
            setMessage('Saved. It now shows at the top-right of your admin page.');
        } catch (e: any) {
            setMessage(e?.message || 'Could not save. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="bg-zinc-950 border border-amber-500/20 rounded-3xl p-6 sm:p-8">
            <div className="flex items-center gap-3 mb-2">
                <div className="p-3 rounded-2xl bg-amber-500 text-black"><Shield size={20} /></div>
                <div>
                    <p className="text-[10px] text-amber-500 font-black uppercase tracking-widest">Owner Only</p>
                    <h3 className="text-lg font-display font-black uppercase tracking-tighter">Your Display Name</h3>
                </div>
            </div>
            <p className="text-xs text-zinc-500 mb-6">
                This is the name shown at the top-right of the admin page. Only you can change yours — admins cannot edit it.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
                <input
                    type="text"
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    placeholder="Your name"
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-bold focus:border-amber-500 outline-none transition-all"
                />
                <button
                    onClick={save}
                    disabled={saving}
                    className="px-8 py-4 bg-amber-500 text-black font-black uppercase tracking-widest text-xs rounded-2xl hover:scale-105 transition-all disabled:opacity-50 shrink-0"
                >
                    {saving ? 'Saving...' : 'Save Name'}
                </button>
            </div>
            {message && <p className="mt-4 text-[11px] text-zinc-400">{message}</p>}
        </div>
    );
};

// Only owners ever receive this component. RLS in Supabase also blocks admins
// from writing, even if they try to call the API directly.
const AdminRoleCard: React.FC<{
    rows: AdminRoleRow[];
    onChanged: () => Promise<void>;
    onToast?: (message: string) => void;
}> = ({ rows, onChanged, onToast }) => {
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');
    const [role, setRole] = useState<AdminRole>('admin');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const ownerCount = rows.filter((r) => r.role === 'owner').length;

    const run = async (action: () => Promise<void>, message: string) => {
        setBusy(true);
        setError(null);
        try {
            await action();
            await onChanged();
            onToast?.(message);
        } catch (e: any) {
            setError(e?.message || 'Could not save. Please try again.');
        } finally {
            setBusy(false);
        }
    };

    const add = () => {
        const clean = email.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(clean)) {
            setError('Enter a valid email address.');
            return;
        }
        if (rows.some((r) => normalizeEmail(r.email) === clean)) {
            setError('That email already has access.');
            return;
        }
        void run(async () => {
            await addAdminRole(clean, role, name);
            setEmail('');
            setName('');
        }, role === 'owner' ? 'OWNER ADDED' : 'ADMIN ADDED');
    };

    const change = (row: AdminRoleRow, next: AdminRole) => {
        if (row.role === 'owner' && next !== 'owner' && ownerCount <= 1) {
            setError('At least one owner must remain.');
            return;
        }
        void run(() => setAdminRole(row.email, next), next === 'owner' ? 'PROMOTED TO OWNER' : 'CHANGED TO ADMIN');
    };

    const remove = (row: AdminRoleRow) => {
        if (row.role === 'owner' && ownerCount <= 1) {
            setError('At least one owner must remain.');
            return;
        }
        if (!window.confirm(`Remove admin access for ${row.email}?`)) return;
        void run(() => removeAdminRole(row.email), 'ACCESS REMOVED');
    };

    return (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-amber-500 text-black"><Crown size={20} /></div>
                <div>
                    <p className="text-[10px] text-amber-500 font-black uppercase tracking-widest">Owner Only</p>
                    <h3 className="text-lg font-display font-black uppercase tracking-tighter">Admin Access</h3>
                </div>
            </div>
            <p className="text-xs text-zinc-500">
                Admins cannot see this panel. Add a Gmail here, then invite that same Gmail in
                Supabase → Authentication → Users so they can set their own password.
                Changing someone to Owner lets them use this panel too.
            </p>

            <div className="space-y-2">
                {rows.map((row) => (
                    <div key={row.email} className="flex flex-col sm:flex-row sm:items-center gap-3 bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4">
                        <div className="flex-1 min-w-0">
                            <p className="text-xs font-bold text-white truncate">{row.display_name || (row.role === 'owner' ? 'Owner' : 'Admin')}</p>
                            <p className="text-[10px] text-zinc-500 font-mono truncate">{row.email}</p>
                        </div>
                        <span className={`text-[9px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg w-fit ${row.role === 'owner' ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-400'}`}>
                            {row.role}
                        </span>
                        <div className="flex gap-2">
                            {row.role === 'admin' ? (
                                <button disabled={busy} onClick={() => change(row, 'owner')} className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-[9px] font-black uppercase tracking-widest hover:bg-amber-500/20 disabled:opacity-50">Make owner</button>
                            ) : (
                                <button disabled={busy || ownerCount <= 1} onClick={() => change(row, 'admin')} className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-400 text-[9px] font-black uppercase tracking-widest hover:text-white disabled:opacity-50">Make admin</button>
                            )}
                            <button disabled={busy} onClick={() => remove(row)} title="Remove access" className="p-2 rounded-xl bg-zinc-800 text-zinc-500 hover:text-red-500 disabled:opacity-50"><Trash2 size={14} /></button>
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-zinc-800 pt-6">
                <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="their@gmail.com" className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs outline-none focus:border-amber-500" />
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Display name (optional)" className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs outline-none focus:border-amber-500" />
                <div className="flex gap-2">
                    <select value={role} onChange={(e) => setRole(e.target.value as AdminRole)} className="bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs font-bold outline-none focus:border-amber-500">
                        <option value="admin">Admin</option>
                        <option value="owner">Owner</option>
                    </select>
                    <button disabled={busy} onClick={add} className="flex-1 px-4 py-3 bg-amber-500 text-black font-black uppercase tracking-widest text-[10px] rounded-xl hover:scale-105 transition-all disabled:opacity-50">Add</button>
                </div>
            </div>
            {error && <p className="text-[11px] text-red-400">{error}</p>}
        </div>
    );
};

interface AdminDashboardProps {
    products: Product[];
    orders: Order[];
    users: User[];
    logs: AdminLog[];
    activity: UserActivity[];
    promoBar: PromoBarSettings;
    decorations: FloatingDecoration[];
    settings: SiteSettings;
    sections: HomepageSection[];
    onUpdateProducts: (p: Product[]) => void;
    onUpdateOrders: (o: Order[]) => void;
    onUpdateUsers: (u: User[]) => void;
    onUpdatePromo: (s: PromoBarSettings) => void;
    onUpdateDecorations: (d: FloatingDecoration[]) => void;
    onUpdateSettings: (s: SiteSettings) => void;
    onUpdateSections: (s: HomepageSection[]) => void;
    onUpdateCoupons: (c: Coupon[]) => void;
    offers?: Offer[];
    onUpdateOffers?: (o: Offer[]) => void;
    onToast?: (message: string) => void;
    ownerName?: string;
    ownerIsOwner?: boolean;
    onSaveOwnerName?: (name: string) => Promise<void>;
    adminRole?: AdminRole | null;
    rolesFromTable?: boolean;
    adminRoles?: AdminRoleRow[];
    onRolesChanged?: () => Promise<void>;
    newOrderCount?: number;
    onClearNewOrders?: () => void;
    onExportBackup?: () => void;
    onLogout: () => void;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({
    products = [],
    orders = [],
    users = [],
    logs = [],
    activity = [],
    settings,
    sections = [],
    promoBar,
    decorations = [],
    onUpdateProducts,
    onUpdateOrders,
    onUpdateUsers,
    onUpdateSettings,
    onUpdateSections,
    onUpdatePromo,
    onUpdateDecorations,
    coupons = [],
    onUpdateCoupons,
    offers = [],
    onUpdateOffers,
    onToast,
    ownerName = 'Admin',
    ownerIsOwner = false,
    onSaveOwnerName,
    adminRole = null,
    rolesFromTable = false,
    adminRoles = [],
    onRolesChanged,
    newOrderCount = 0,
    onClearNewOrders,
    onExportBackup,
    onLogout
}) => {
    const [activeTab, setActiveTab] = useState('overview');
    const [searchQuery, setSearchQuery] = useState('');
    const [mobileNavOpen, setMobileNavOpen] = useState(false);

    // Opening the Orders page counts as "seen" — clear the new-order badge.
    useEffect(() => {
        if (activeTab === 'orders' && newOrderCount > 0) onClearNewOrders?.();
    }, [activeTab, newOrderCount, onClearNewOrders]);

    const stats = useMemo(() => {
        const totalRevenue = (orders || [])
            .filter(o => o?.status !== 'cancelled')
            .reduce((acc, o) => acc + (o?.total || 0), 0);

        const activeUsers = (users || []).filter(u => u?.status === 'active').length;
        // Shirts keep stock per colour/size, not in `variants`, so the old
        // variant check always showed zero. Use the same stock maths as the shop.
        const lowStockProducts = (products || []).filter(p =>
            totalProductStock(p, settings) <= (p.low_stock_threshold ?? 5)
        );
        const totalViews = (activity || []).filter(a => a?.type === 'page_view').length;

        return {
            revenue: totalRevenue,
            orders: (orders || []).length,
            users: activeUsers,
            lowStock: lowStockProducts.length,
            lowStockProducts,
            views: totalViews
        };
    }, [orders, users, products, activity, settings]);

    const menuItems = [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'products', label: 'Products', icon: Package },
        { id: 'shirts', label: 'Shirt Sizes', icon: Shirt },
        { id: 'sale', label: 'Sale Items', icon: Tag },
  { id: 'offers', label: 'Offers', icon: Gift },
        { id: 'cms', label: 'Storefront CMS', icon: Eye },
        { id: 'orders', label: 'Orders', icon: ShoppingCart },
        { id: 'users', label: 'Users & Roles', icon: Users },
        { id: 'analytics', label: 'Analytics', icon: Activity },
        { id: 'reviews', label: 'Customer Reviews', icon: Star },
        { id: 'prints', label: 'Printed For Customers', icon: Shirt },
        { id: 'designs', label: 'Designs', icon: Palette },
        { id: 'coupons', label: 'Discounts', icon: Tag },
        { id: 'decorations', label: 'Ornaments', icon: Zap },
        { id: 'logs', label: 'Audit Logs', icon: Shield },
        { id: 'settings', label: 'Settings', icon: Settings },
    ];

    const renderContent = () => {
        if (activeTab === 'products') return <ProductManager products={products} categories={settings.categories || []} onUpdate={onUpdateProducts} onUpdateSettings={onUpdateSettings} settings={settings} />;
        if (activeTab === 'shirts') return <ShirtSizesManager settings={settings} onUpdate={onUpdateSettings} />;
        if (activeTab === 'sale') return <SaleManager products={products} onUpdate={onUpdateProducts} />;
  if (activeTab === 'offers') return <OfferManager offers={offers} onUpdate={onUpdateOffers || (() => {})} settings={settings} showToast={onToast || (() => {})} />;
        if (activeTab === 'cms') return <CMSManager sections={sections} onUpdate={onUpdateSections} />;
        if (activeTab === 'orders') return <OrderManager orders={orders} onUpdate={onUpdateOrders} />;
        if (activeTab === 'users') return <UserManager users={users} onUpdate={onUpdateUsers} />;
        if (activeTab === 'analytics') return <AnalyticsManager activity={activity} orders={orders} products={products} />;
        if (activeTab === 'reviews') return <ReviewManager settings={settings} onUpdate={onUpdateSettings} />;
        if (activeTab === 'prints') return <PrintedWorkManager settings={settings} onUpdate={onUpdateSettings} onToast={onToast} />;
        if (activeTab === 'designs') return <DesignManager settings={settings} onUpdate={onUpdateSettings} />;
        if (activeTab === 'settings') return (
            <div className="space-y-6">
                {ownerIsOwner && onSaveOwnerName && (
                    <OwnerNameCard name={ownerName} onSave={onSaveOwnerName} />
                )}
                {adminRole === 'owner' && rolesFromTable && onRolesChanged && (
                    <AdminRoleCard rows={adminRoles} onChanged={onRolesChanged} onToast={onToast} />
                )}
                <SettingsManager settings={settings} onUpdate={onUpdateSettings} onUpdatePromo={onUpdatePromo} promoBar={promoBar} />
            </div>
        );
        if (activeTab === 'decorations') return <DecorationManager decorations={decorations} onUpdate={onUpdateDecorations} />;
        if (activeTab === 'coupons') return <CouponManager coupons={coupons} onUpdate={onUpdateCoupons} />;
        if (activeTab === 'logs') return <LogViewer logs={logs} />;

        return (
            <div className="space-y-10 animate-in fade-in duration-500">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-display font-black uppercase tracking-tighter">Sacred Archives Overview</h2>
                    <button
                        onClick={() => setActiveTab('sale')}
                        className="flex items-center gap-2 px-5 py-2.5 bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-black uppercase tracking-widest rounded-xl hover:bg-red-500/20 transition-all"
                    >
                        <Tag size={14} /> Manage Sale Items
                    </button>
                </div>
                {/* Stats Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    <StatCard
                        label="Total Revenue"
                        value={`EGP ${stats.revenue.toLocaleString()}`}
                        trend="+12.5%"
                        positive={true}
                        icon={TrendingUp}
                    />
                    <StatCard
                        label="Orders"
                        value={stats.orders.toString()}
                        trend="+5"
                        positive={true}
                        icon={ShoppingCart}
                    />
                    <StatCard
                        label="Active Users"
                        value={stats.users.toString()}
                        trend="+24"
                        positive={true}
                        icon={Users}
                    />
                    <StatCard
                        label="Stock Alerts"
                        value={stats.lowStock.toString()}
                        trend={stats.lowStock > 0 ? "Needs Review" : "Healthy"}
                        positive={stats.lowStock === 0}
                        icon={Package}
                        warning={stats.lowStock > 0}
                    />
                </div>

                {/* Middle Row */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Recent Activity */}
                    <div className="lg:col-span-2 bg-zinc-950 border border-zinc-900 rounded-3xl p-8">
                        <div className="flex items-center justify-between mb-8">
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Live Activity</h3>
                            <button onClick={() => setActiveTab('analytics')} className="text-xs text-amber-500 font-bold uppercase tracking-widest hover:underline">View All</button>
                        </div>
                        <div className="space-y-6">
                            {(activity || []).slice(0, 5).map((act, i) => (
                                <div key={act?.id || i} className="flex items-center gap-4 group">
                                    <div className="w-10 h-10 rounded-xl bg-zinc-900 flex items-center justify-center text-zinc-500 group-hover:bg-amber-500 group-hover:text-black transition-all">
                                        {act?.type === 'page_view' && <Eye size={18} />}
                                        {act?.type === 'add_to_cart' && <Plus size={18} />}
                                        {act?.type === 'purchase' && <ShoppingCart size={18} />}
                                        {!['page_view', 'add_to_cart', 'purchase'].includes(act?.type || '') && <Activity size={18} />}
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-sm font-bold text-white uppercase tracking-wider">{(act?.type || 'UNKNOWN').replace(/_/g, ' ')}</p>
                                        <p className="text-xs text-zinc-500">{act?.path || '/'} • {(act?.device || 'UNKNOWN').split(' ')[0]}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] text-zinc-600 uppercase font-black">
                                            {act?.timestamp ? new Date(act.timestamp).toLocaleTimeString() : '--:--:--'}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Stock Warnings */}
                    <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8">
                        <h3 className="text-xl font-display font-black uppercase tracking-tighter mb-8">Low Stock</h3>
                        <div className="space-y-6">
                            {stats.lowStockProducts.slice(0, 4).map(p => (
                                <div key={p.id} className="flex items-center gap-4">
                                    <img src={p.image} className="w-12 h-12 rounded-lg object-cover bg-zinc-900" alt="" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-bold truncate uppercase tracking-wider">{p.name}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                                            <span className="text-[10px] text-red-500 font-black uppercase">
                                                {totalProductStock(p, settings)} left • restock soon
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {stats.lowStockProducts.length === 0 && (
                                    <div className="flex flex-col items-center justify-center py-12 text-zinc-700">
                                        <Shield size={48} className="mb-4 opacity-20" />
                                        <p className="text-xs uppercase tracking-[0.2em] font-bold">Inventory Optimal</p>
                                    </div>
                                )}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="glass-admin min-h-screen text-white flex font-sans">
            {/* Mobile backdrop — tap to close the menu */}
            {mobileNavOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
                    onClick={() => setMobileNavOpen(false)}
                />
            )}

            {/* Sidebar — slides in on phones, always visible from laptops up */}
            <aside className={`w-[85vw] max-w-[288px] border-r border-zinc-900 flex flex-col fixed inset-y-0 left-0 z-50 transform transition-transform duration-300 lg:w-72 lg:translate-x-0 ${mobileNavOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="p-5 sm:p-8 border-b border-zinc-900 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="gp-brand-tile w-10 h-10 rounded-lg flex items-center justify-center font-brand font-black text-black text-xl shrink-0">
                            GP
                        </div>
                        <div className="min-w-0">
                            <h1 className="font-display font-black tracking-tighter text-lg">ADMIN</h1>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Admin Console</p>
                        </div>
                    </div>
                    <button
                        onClick={() => setMobileNavOpen(false)}
                        className="lg:hidden p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5 shrink-0"
                        aria-label="Close menu"
                    >
                        <X size={18} />
                    </button>
                </div>

                <nav className="flex-1 p-4 space-y-1 overflow-y-auto custom-scrollbar">
                    {menuItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => { setActiveTab(item.id); setMobileNavOpen(false); }}
                            className={`gp-nav-item w-full flex items-center gap-3 px-4 py-3.5 rounded-xl group ${activeTab === item.id ? 'gp-nav-active' : ''}`}
                        >
                            <item.icon size={20} />
                            <span className="text-sm uppercase tracking-wider">{item.label}</span>
                            {item.id === 'orders' && newOrderCount > 0 && (
                                <span className="ml-auto min-w-[22px] h-[22px] px-1.5 rounded-full bg-red-500 text-black text-[10px] font-black flex items-center justify-center">
                                    {newOrderCount}
                                </span>
                            )}
                        </button>
                    ))}
                </nav>

                <div className="p-4 border-t border-zinc-900">
                    <button
                        onClick={onLogout}
                        className="gp-nav-item gp-logout w-full flex items-center gap-3 px-4 py-3 rounded-xl group"
                    >
                        <LogOut size={20} />
                        <span className="text-sm uppercase tracking-wider">Leave Sanctuary</span>
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 ml-0 lg:ml-72 min-w-0">
                <header className="h-20 sm:h-24 border-b border-zinc-900 flex items-center justify-between gap-3 px-4 sm:px-10 sticky top-0 bg-black/50 backdrop-blur-xl z-40">
                    <button
                        onClick={() => setMobileNavOpen(true)}
                        className="lg:hidden p-2.5 rounded-xl bg-white/5 border border-white/10 text-amber-500 shrink-0"
                        aria-label="Open menu"
                    >
                        <Menu size={20} />
                    </button>
                    <div className="flex items-center gap-4 bg-zinc-900/50 border border-zinc-800 rounded-2xl px-4 py-2 w-full sm:w-96 min-w-0">
                        <Search size={18} className="text-zinc-500" />
                        <input
                            type="text"
                            placeholder="Search data vaults..."
                            className="bg-transparent border-none outline-none text-sm w-full"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <div className="flex items-center gap-3 sm:gap-6 shrink-0">
                        <button
                            onClick={() => window.open(window.location.href.split('?')[0], '_blank', 'noopener,noreferrer')}
                            title="View live store in a new tab"
                            className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-amber-500 hover:bg-zinc-800 transition-all shrink-0"
                        >
                            <ExternalLink size={18} />
                        </button>
                        {newOrderCount > 0 && (
                            <button
                                onClick={() => { setActiveTab('orders'); setMobileNavOpen(false); onClearNewOrders?.(); }}
                                title={`${newOrderCount} new order${newOrderCount > 1 ? 's' : ''}`}
                                className="relative p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 transition-all shrink-0"
                            >
                                <Bell size={18} />
                                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-black text-[10px] font-black flex items-center justify-center">
                                    {newOrderCount}
                                </span>
                            </button>
                        )}
                        {onExportBackup && (
                            <button
                                onClick={onExportBackup}
                                title="Download backup (products, orders, settings)"
                                className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-amber-500 hover:bg-zinc-800 transition-all shrink-0"
                            >
                                <Download size={18} />
                            </button>
                        )}
                        <div className="hidden sm:flex flex-col text-right">
                            <p className="text-sm font-bold uppercase tracking-wider">{ownerName}</p>
                            <p className="text-[10px] text-amber-500 font-black uppercase tracking-widest">{adminRole === 'owner' ? 'Owner Access' : 'Admin Access'}</p>
                        </div>
                        <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center font-display text-amber-500 text-xl overflow-hidden">
                            {(ownerName || '').trim().charAt(0).toUpperCase() || 'A'}
                        </div>
                    </div>
                </header>

                <div className="p-4 sm:p-6 lg:p-10">
                    {renderContent()}
                </div>
            </main>
        </div>
    );
};

export default AdminDashboard;
