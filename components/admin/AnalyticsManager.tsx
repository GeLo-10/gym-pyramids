import React, { useMemo, useState } from 'react';
import {
    TrendingUp,
    Users,
    MousePointer2,
    Clock,
    ArrowUpRight,
    ArrowDownRight,
    Search,
    Download,
    Calendar,
    ShoppingCart,
    Eye,
    Zap,
    History,
    Monitor,
    Smartphone,
    Layers,
    Trophy,
    Activity
} from 'lucide-react';
import { UserActivity, Order, Product } from '../../types';

interface AnalyticsManagerProps {
    activity: UserActivity[];
    orders: Order[];
    products: Product[];
}

const AnalyticsManager: React.FC<AnalyticsManagerProps> = ({ activity, orders, products }) => {
    const [timeRange, setTimeRange] = useState<'week' | 'month' | 'year'>('month');

    // Process stats
    const stats = useMemo(() => {
        const safeOrders = orders || [];
        const safeActivity = activity || [];

        const totalRevenue = safeOrders.reduce((acc, o) => acc + (o?.total || 0), 0);
        const dayOrders = safeOrders.filter(o => {
            if (!o?.created_at) return false;
            const date = new Date(o.created_at);
            return date.toDateString() === new Date().toDateString();
        });

        const views = safeActivity.filter(a => a?.type === 'page_view').length;
        const conversions = safeActivity.filter(a => a?.type === 'purchase').length;
        const convRate = views > 0 ? (conversions / views) * 100 : 0;

        const sessions = new Set(safeActivity.map(a => a?.session_id).filter(Boolean)).size;
        const depth = sessions > 0 ? (safeActivity.length / sessions).toFixed(1) : '0.0';

        return {
            revenue: totalRevenue.toLocaleString(),
            views,
            convRate: convRate.toFixed(1),
            dayOrdersCount: dayOrders.length,
            sessions,
            depth
        };
    }, [orders, activity]);

    const topProducts = useMemo(() => {
        const safeOrders = orders || [];
        const safeProducts = products || [];

        // Calculate real popularity from activity/orders
        const salesCount = safeOrders.reduce((acc: Record<string, number>, order) => {
            (order?.items || []).forEach(item => {
                if (item?.product_id) {
                    acc[item.product_id] = (acc[item.product_id] || 0) + (item?.quantity || 0);
                }
            });
            return acc;
        }, {});

        return safeProducts
            .map(p => ({ ...p, sales: salesCount[p?.id || ''] || 0 }))
            .sort((a, b) => (b.sales || 0) - (a.sales || 0))
            .slice(0, 5);
    }, [products, orders]);

    const handleExport = () => {
        const data = activity.map(a => `${a.timestamp},${a.type},${a.path},${a.device}`).join('\n');
        const blob = new Blob([data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `titans_behavior_${new Date().toISOString().split('T')[0]}.csv`;
        a.click();
    };

    return (
        <div className="space-y-10 animate-in fade-in duration-500 pb-20">
            {/* Realtime Pulse */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <MiniStat
                    label="Current Session Depth"
                    value={stats.depth}
                    icon={MousePointer2}
                    trend="+12%"
                    positive={true}
                />
                <MiniStat
                    label="Unique Sessions"
                    value={stats.sessions.toString()}
                    icon={Activity}
                    trend="+5"
                    positive={true}
                />
                <MiniStat
                    label="Conversion Rituals"
                    value={`${stats.convRate}%`}
                    icon={Zap}
                    trend="+0.8%"
                    positive={true}
                />
                <MiniStat
                    label="Global Population"
                    value="2.4k"
                    icon={Users}
                    trend="+142"
                    positive={true}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Revenue Chart Mockup */}
                <div className="lg:col-span-2 bg-zinc-950 border border-zinc-900 rounded-[2.5rem] p-10 flex flex-col shadow-2xl relative overflow-hidden group">
                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-amber-500/5 to-transparent pointer-events-none"></div>

                    <div className="flex items-center justify-between mb-12 relative z-10">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 flex items-center justify-center text-amber-500 transition-all group-hover:scale-110">
                                <TrendingUp size={24} />
                            </div>
                            <div>
                                <h3 className="text-2xl font-display font-black uppercase tracking-tighter">Revenue Alchemy</h3>
                                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold font-mono">Current Trajectory: ${stats.revenue}</p>
                            </div>
                        </div>
                        <div className="flex bg-zinc-900 p-1.5 rounded-2xl border border-zinc-800">
                            {(['week', 'month', 'year'] as const).map(r => (
                                <button
                                    key={r}
                                    onClick={() => setTimeRange(r)}
                                    className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${timeRange === r ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-zinc-500 hover:text-white'
                                        }`}
                                >
                                    {r[0]}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex-1 flex items-end gap-3 min-h-[300px] pb-4 px-2 relative z-10">
                        {/* Interactive Bars */}
                        {[35, 55, 45, 80, 60, 95, 40, 70, 85, 100, 75, 90].map((h, i) => (
                            <div key={i} className="flex-1 group/bar relative">
                                <div
                                    className="bg-zinc-900 group-hover/bar:bg-amber-500 transition-all duration-500 rounded-t-2xl relative shadow-inner"
                                    style={{ height: `${h}%` }}
                                >
                                    <div className="absolute -top-12 left-1/2 -translate-x-1/2 bg-white text-black text-[10px] font-black px-3 py-1.5 rounded-xl opacity-0 group-hover/bar:opacity-100 transition-all transform scale-90 group-hover/bar:scale-100 whitespace-nowrap shadow-2xl z-20">
                                        ${(h * 240).toLocaleString()} VAL
                                    </div>
                                    <div className="absolute inset-x-2 top-2 h-1 bg-white/10 rounded-full opacity-0 group-hover/bar:opacity-100 transition-opacity"></div>
                                </div>
                                <div className="mt-6 text-[9px] text-zinc-700 font-black tracking-widest text-center uppercase group-hover/bar:text-amber-500 transition-colors">
                                    {['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][i]}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Top Products */}
                <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] p-10 shadow-2xl overflow-hidden relative group">
                    <div className="absolute top-0 right-0 p-8 text-amber-500/5 pointer-events-none">
                        <Trophy size={160} />
                    </div>
                    <h3 className="text-xl font-display font-black uppercase tracking-tighter mb-10 flex items-center gap-2">
                        <Trophy size={20} className="text-amber-500" /> Legendary Relics
                    </h3>
                    <div className="space-y-8 relative z-10">
                        {topProducts.map((p, i) => (
                            <div key={p.id} className="flex items-center gap-6 group/item cursor-pointer">
                                <div className="relative shrink-0">
                                    <div className="w-16 h-16 rounded-[1.25rem] bg-zinc-900 border border-zinc-800 overflow-hidden transition-all group-hover/item:border-amber-500/50 group-hover/item:scale-105">
                                        <img src={p.image} className="w-full h-full object-cover grayscale group-hover/item:grayscale-0 transition-all duration-700" alt="" />
                                    </div>
                                    <div className="absolute -top-3 -left-3 w-7 h-7 bg-amber-500 text-black text-xs font-black rounded-xl flex items-center justify-center shadow-lg group-hover/item:rotate-12 transition-transform">
                                        {i + 1}
                                    </div>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate uppercase tracking-wider text-zinc-300 group-hover/item:text-white transition-colors">{p.name}</p>
                                    <p className="text-[10px] text-zinc-600 font-mono mt-1 group-hover/item:text-amber-500/60 transition-colors">VAL: ${p.price.toFixed(2)}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-lg font-display font-black text-white group-hover/item:text-amber-500 transition-colors">{(p as any).sales || 0}</p>
                                    <p className="text-[9px] text-zinc-600 uppercase font-black tracking-widest">MANIFESTED</p>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button className="w-full mt-12 py-4 border border-zinc-900 rounded-2xl text-[10px] font-black uppercase tracking-widest text-zinc-600 hover:text-white hover:border-zinc-700 transition-all">
                        View Entire Registry
                    </button>
                </div>
            </div>

            {/* Interaction Logs */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] overflow-hidden shadow-2xl">
                <div className="p-10 border-b border-zinc-900 flex flex-col md:flex-row justify-between items-center gap-6 bg-zinc-900/10">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-amber-500">
                            <Layers size={24} />
                        </div>
                        <div>
                            <h3 className="text-2xl font-display font-black uppercase tracking-tighter">Titans' Path</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mt-1">Real-time behavioral stream</p>
                        </div>
                    </div>
                    <button
                        onClick={handleExport}
                        className="flex items-center gap-3 px-8 py-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 hover:text-white hover:border-zinc-700 transition-all group"
                    >
                        <Download size={16} className="group-hover:-translate-y-1 transition-transform" /> Export Behavior Map
                    </button>
                </div>
                <div className="p-0">
                    {(activity || []).slice(0, 10).map((act, i) => (
                        <div key={act?.id || i} className={`p-8 flex items-center gap-8 ${i !== 0 ? 'border-t border-zinc-900/50' : ''} hover:bg-zinc-900/40 transition-all group`}>
                            <div className="flex flex-col items-center">
                                <div className="w-2 h-2 rounded-full bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.5)]"></div>
                                <div className="w-px h-12 bg-zinc-900 mt-2"></div>
                            </div>
                            <div className="lg:w-32 text-[10px] font-black text-zinc-600 uppercase font-mono group-hover:text-amber-500 transition-colors">
                                {act?.timestamp ? new Date(act.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--'}
                            </div>
                            <div className="flex-1">
                                <p className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-3">
                                    <span className="text-amber-500/50">TITAN::{act?.type?.toUpperCase() || 'UNKNOWN'}</span>
                                    <span className="w-1.5 h-1.5 rounded-full bg-zinc-800"></span>
                                    <span className="text-zinc-400 group-hover:text-white transition-colors">{act?.path || '/'}</span>
                                </p>
                                <div className="flex items-center gap-4 mt-2">
                                    <p className="text-[10px] text-zinc-600 italic font-mono truncate max-w-lg">
                                        ID: {act?.session_id || 'anonymous'}
                                    </p>
                                    <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-tighter text-zinc-700">
                                        {(act?.device || '').includes('Windows') ? <Monitor size={10} /> : <Smartphone size={10} />}
                                        {(act?.device || 'UNKNOWN').split(' ')[0]} PROTOCOL
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                    {(!activity || activity.length === 0) && (
                        <div className="p-32 text-center text-zinc-800">
                            <Activity size={64} className="mx-auto mb-6 opacity-10" />
                            <p className="text-sm font-black uppercase tracking-widest">Awaiting Titan Manifestation...</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const MiniStat = ({ label, value, icon: Icon, trend, positive }: any) => (
    <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 transition-all hover:bg-zinc-900/50 group shadow-lg">
        <div className="flex items-center justify-between mb-6">
            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-amber-500 transition-all group-hover:scale-110 group-hover:border-amber-500/30">
                <Icon size={20} />
            </div>
            <div className={`text-[10px] font-black flex items-center gap-1 px-3 py-1 rounded-full ${positive ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                {positive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {trend}
            </div>
        </div>
        <p className="text-[10px] text-zinc-600 uppercase tracking-[0.2em] font-black mb-2 group-hover:text-zinc-400 transition-colors">{label}</p>
        <p className="text-4xl font-display font-black tracking-tighter text-white group-hover:text-amber-500 transition-colors uppercase">{value}</p>
    </div>
);

export default AnalyticsManager;
