import React, { useState } from 'react';
import {
    ShoppingCart,
    Clock,
    CheckCircle2,
    Truck,
    Ban,
    Search,
    Download,
    Eye,
    MoreVertical,
    MapPin,
    CreditCard,
    MessageSquare,
    MessageCircle,
    ChevronRight,
    Filter,
    X,
    FileText,
    Save,
    Printer
} from 'lucide-react';
import { Order } from '../../types';

const STATUS_LABELS: Record<string, string> = {
    not_delivered: 'Not Delivered',
    on_the_way: 'On the Way',
    delivered: 'Delivered',
    cancelled: 'Cancelled'
};

type StatusFilter = 'all' | Order['status'];

const FILTERS: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All Orders' },
    { value: 'not_delivered', label: 'Not Delivered' },
    { value: 'on_the_way', label: 'On the Way' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'cancelled', label: 'Cancelled' },
];

interface OrderManagerProps {
    orders: Order[];
    onUpdate: (orders: Order[]) => void;
}

const OrderManager: React.FC<OrderManagerProps> = ({ orders, onUpdate }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

    const filteredOrders = orders.filter(o =>
        (statusFilter === 'all' || o.status === statusFilter) &&
        (
            o.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
            o.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            (o.customer_phone || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
    );

    const updateStatus = (id: string, status: Order['status']) => {
        onUpdate(orders.map(o => o.id === id ? { ...o, status } : o));
    };

    const saveNote = (id: string, notes: string) => {
        onUpdate(orders.map(o => o.id === id ? { ...o, notes } : o));
    };

    const handleExport = (type: 'csv' | 'pdf' | 'excel') => {
        alert(`Generating ${type.toUpperCase()} report for ${orders.length} orders...`);
        // In a real app, this would trigger a download
        const data = orders.map(o => `${o.id},${o.customer_name},${o.total},${o.status}`).join('\n');
        const blob = new Blob([data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.setAttribute('hidden', '');
        a.setAttribute('href', url);
        a.setAttribute('download', `orders_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    // Customers may type 01xxxxxxxxx, +20..., 0020... or 20...
    // WhatsApp needs the number with no spaces and with the country code.
    const whatsappLink = (order: Order): string | null => {
        const raw = String(order.customer_phone || '').replace(/\D/g, '');
        if (!raw) return null;
        let number = raw;
        if (number.startsWith('00')) number = number.slice(2);
        else if (number.startsWith('0')) number = `20${number.slice(1)}`;
        const message =
            `Hello ${order.customer_name || 'there'}, this is GYM PYRAMIDS. ` +
            `I am following up on your order #${order.id.slice(0, 8)} ` +
            `(EGP ${Number(order.total || 0).toFixed(2)}). Thank you!`;
        return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    };

    const esc = (value: unknown): string =>
        String(value ?? '').replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        } as Record<string, string>)[ch] || ch);

    // Opens a clean, print-ready invoice instead of printing the dark admin UI.
    const printInvoice = (order: Order) => {
        const win = window.open('', '_blank');
        if (!win) {
            alert('Please allow pop-ups for this site so the invoice can open.');
            return;
        }
        const rows = (order.items || []).map((item) => `
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #ddd">${esc(item.name)}</td>
              <td style="padding:10px 0;border-bottom:1px solid #ddd">${esc([item.selected_size, item.selected_color].filter(Boolean).join(' / '))}</td>
              <td style="padding:10px 0;border-bottom:1px solid #ddd;text-align:center">${esc(item.quantity)}</td>
              <td style="padding:10px 0;border-bottom:1px solid #ddd;text-align:right">EGP ${Number(item.price || 0).toFixed(2)}</td>
            </tr>`).join('');
        win.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Invoice ${esc(order.id.slice(0, 8))}</title>
<style>
  body{font-family:Arial,sans-serif;color:#111;padding:32px;max-width:800px;margin:auto}
  h1{letter-spacing:4px;margin:0 0 4px} h2{font-size:14px;margin:0 0 24px;color:#666}
  table{width:100%;border-collapse:collapse;margin-top:24px;font-size:13px}
  th{text-align:left;text-transform:uppercase;font-size:10px;letter-spacing:1px;color:#666;border-bottom:2px solid #111;padding:8px 0}
  .total{font-size:20px;font-weight:bold;text-align:right;margin-top:20px}
  .meta{font-size:12px;line-height:1.7;color:#444}
  @media print{body{padding:0}}
</style></head><body>
  <h1>GYM PYRAMIDS</h1>
  <h2>ORDER INVOICE</h2>
  <div class="meta">
    <strong>Order #${esc(order.id.slice(0, 8))}</strong><br>
    Date: ${esc(new Date(order.created_at).toLocaleString())}<br>
    Customer: ${esc(order.customer_name)}<br>
    Phone: ${esc(order.customer_phone || '—')}<br>
    Address: ${esc(order.shipping_address || '—')}<br>
    Payment: ${esc(order.payment_method || '—')} &nbsp;•&nbsp; Status: ${esc(STATUS_LABELS[order.status] || order.status)}
  </div>
  <table><thead><tr><th>Item</th><th>Variant</th><th style="text-align:center">Qty</th><th style="text-align:right">Price</th></tr></thead>
  <tbody>${rows}</tbody></table>
  <div class="total">Total: EGP ${Number(order.total || 0).toFixed(2)}</div>
  <p style="margin-top:48px;font-size:10px;color:#888;text-align:center">Thank you for shopping with GYM PYRAMIDS.</p>
</body></html>`);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 300);
    };

    const getStatusColor = (status: Order['status']) => {
        switch (status) {
            case 'delivered': return 'text-green-500 bg-green-500/10';
            case 'on_the_way': return 'text-orange-500 bg-orange-500/10';
            case 'not_delivered': return 'text-red-500 bg-red-500/10';
            case 'cancelled': return 'text-red-500 bg-red-500/10';
            default: return 'text-zinc-500 bg-zinc-900';
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Orders Toolbar */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl">
                <div className="p-8 border-b border-zinc-900 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-900/10">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-amber-500 text-black rounded-2xl shadow-lg shadow-amber-500/20">
                            <ShoppingCart size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Divine Orders</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold font-mono">Archive: {orders.length} Records</p>
                        </div>
                    </div>
                    <div className="flex gap-4">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                            <input
                                type="text"
                                placeholder="Locate order..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-12 pr-6 text-[10px] font-black uppercase focus:border-amber-500 transition-all w-full md:w-64 outline-none"
                            />
                        </div>
                        <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                            <button
                                onClick={() => handleExport('csv')}
                                className="p-2 hover:text-amber-500 transition-all group relative"
                            >
                                <Download size={16} />
                                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-black text-[8px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-zinc-800">Export CSV</span>
                            </button>
                            <button
                                onClick={() => handleExport('pdf')}
                                className="p-2 hover:text-amber-500 transition-all group relative"
                            >
                                <FileText size={16} />
                                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-black text-[8px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap border border-zinc-800">Export PDF</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Status filters — one tap to focus on what still needs work */}
                <div className="px-6 sm:px-8 py-5 flex flex-wrap gap-2 border-b border-zinc-900">
                    {FILTERS.map((f) => {
                        const count = f.value === 'all' ? orders.length : orders.filter(o => o.status === f.value).length;
                        const active = statusFilter === f.value;
                        return (
                            <button
                                key={f.value}
                                onClick={() => setStatusFilter(f.value)}
                                className={`px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all border ${active
                                    ? 'bg-amber-500 text-black border-amber-500'
                                    : 'bg-zinc-900 text-zinc-500 border-zinc-800 hover:text-white'
                                }`}
                            >
                                {f.label} <span className={active ? 'opacity-70' : 'opacity-50'}>{count}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-zinc-900 bg-zinc-900/20">
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">ID & Status</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">Titan (Customer)</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">Arsenal (Items)</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">Total</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">Method</th>
                                <th className="p-6 text-[10px] font-black uppercase tracking-widest text-zinc-500">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {[...filteredOrders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).map(order => (
                                <tr key={order.id} className="border-b border-zinc-900 hover:bg-zinc-900/10 transition-colors group">
                                    <td className="p-6">
                                        <div className="flex flex-col gap-2">
                                            <span className="text-[10px] font-mono text-white font-bold opacity-60">#{order.id.slice(0, 8)}</span>
                                            <select
                                                value={order.status}
                                                onChange={(e) => updateStatus(order.id, e.target.value as any)}
                                                className={`text-[9px] font-black uppercase tracking-widest rounded-lg px-2 py-1 outline-none border transition-all ${getStatusColor(order.status)} border-transparent focus:border-amber-500 cursor-pointer`}
                                            >
                                                <option value="not_delivered">Not Delivered</option>
                                                <option value="on_the_way">On the Way</option>
                                                <option value="delivered">Delivered</option>
                                                <option value="cancelled">Cancelled</option>
                                            </select>
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <div>
                                            <p className="text-sm font-bold text-white uppercase tracking-wider">{order.customer_name}</p>
                                            <p className="text-[10px] text-zinc-500 font-mono italic">{order.customer_phone || 'No phone'}</p>
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <div className="flex items-center gap-1">
                                            {order.items.slice(0, 3).map((item, i) => (
                                                <img key={i} src={item.image} className="w-8 h-8 rounded-lg object-cover bg-zinc-900 border border-zinc-800" alt="" />
                                            ))}
                                            {order.items.length > 3 && (
                                                <div className="w-8 h-8 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-[10px] font-black text-amber-500">
                                                    +{order.items.length - 3}
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <p className="text-sm font-mono font-black text-white">EGP {order.total.toFixed(2)}</p>
                                    </td>
                                    <td className="p-6">
                                        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-zinc-500">
                                            {order.payment_method === 'online' ? <CreditCard size={12} className="text-amber-500" /> : <Truck size={12} />}
                                            {order.payment_method}
                                        </div>
                                    </td>
                                    <td className="p-6">
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setSelectedOrder(order)}
                                                className="p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-all hover:text-amber-500"
                                            >
                                                <Eye size={16} />
                                            </button>
                                            {whatsappLink(order) && (
                                                <a
                                                    href={whatsappLink(order)!}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    title="Message customer on WhatsApp"
                                                    className="p-2 bg-green-500/10 hover:bg-green-500/20 border border-green-500/30 rounded-xl text-green-400 transition-all"
                                                >
                                                    <MessageCircle size={16} />
                                                </a>
                                            )}
                                            <button
                                                onClick={() => {
                                                    const note = prompt("Edit Order Notes:", order.notes || "");
                                                    if (note !== null) saveNote(order.id, note);
                                                }}
                                                className={`p-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-all ${order.notes ? 'text-amber-500' : 'text-zinc-600'}`}
                                            >
                                                <MessageSquare size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {filteredOrders.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="p-12 text-center text-[10px] font-black uppercase tracking-widest text-zinc-600">
                                        No orders match this filter.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Order Detail Modal */}
            {selectedOrder && (
                <div className="fixed inset-0 z-[100] flex justify-center items-center p-6">
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={() => setSelectedOrder(null)}></div>
                    <div className="relative w-full max-w-4xl bg-zinc-950 border border-zinc-900 rounded-[3rem] overflow-hidden shadow-2xl flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-500">
                        <div className="p-10 border-b border-zinc-900 bg-zinc-900/10 flex items-center justify-between">
                            <div className="flex items-center gap-6">
                                <div className="w-16 h-16 bg-amber-500 rounded-2xl flex items-center justify-center text-black">
                                    <ShoppingCart size={32} />
                                </div>
                                <div>
                                    <h3 className="text-3xl font-display font-black uppercase tracking-tighter">ORDER #{selectedOrder.id.slice(0, 8)}</h3>
                                    <p className="text-[10px] text-zinc-500 font-black uppercase tracking-[0.4em] mt-1">Placed on {new Date(selectedOrder.created_at).toLocaleString()}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => printInvoice(selectedOrder)}
                                    title="Print invoice"
                                    className="p-3 bg-amber-500 text-black rounded-2xl hover:bg-amber-400 transition-all"
                                >
                                    <Printer size={20} />
                                </button>
                                <button onClick={() => setSelectedOrder(null)} className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl hover:bg-zinc-800 transition-all">
                                    <X size={24} />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-10 space-y-12 custom-scrollbar">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
                                {/* Customer Info */}
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Titan Details</label>
                                    <div className="bg-zinc-900/50 p-6 rounded-3xl border border-zinc-900 space-y-2">
                                        <p className="font-bold text-lg text-white uppercase">{selectedOrder.customer_name}</p>
                                        <div className="text-zinc-500 text-xs font-mono">
                                            <p>{selectedOrder.customer_phone || 'No phone'}</p>
                                            {selectedOrder.customer_email && <p className="mt-1 text-zinc-600">{selectedOrder.customer_email}</p>}
                                        </div>
                                        <p className="text-zinc-400 text-xs">{selectedOrder.shipping_address}</p>
                                        {(selectedOrder.shipping_area || selectedOrder.shipping_center || selectedOrder.shipping_governorate || selectedOrder.shipping_street || selectedOrder.shipping_building || selectedOrder.shipping_floor || selectedOrder.shipping_landmark || selectedOrder.shipping_district || selectedOrder.shipping_city) && (
                                            <p className="text-zinc-500 text-xs font-mono space-x-1">
                                                {[
                                                    selectedOrder.shipping_area || selectedOrder.shipping_district,
                                                    selectedOrder.shipping_center,
                                                    selectedOrder.shipping_street,
                                                    selectedOrder.shipping_building && `Bldg ${selectedOrder.shipping_building}`,
                                                    selectedOrder.shipping_floor && `Floor ${selectedOrder.shipping_floor}`,
                                                    selectedOrder.shipping_governorate || selectedOrder.shipping_city,
                                                    selectedOrder.shipping_landmark && `Near: ${selectedOrder.shipping_landmark}`
                                                ].filter(Boolean).join(' · ')}
                                            </p>
                                        )}
                                        <div className="pt-4 flex items-center gap-2 text-zinc-400">
                                            <MapPin size={14} />
                                            <span className="text-[10px] font-black uppercase tracking-widest">Delivery Area</span>
                                            {selectedOrder.shipping_governorate_id && (
                                                <span className="text-[10px] font-mono text-zinc-600">#{selectedOrder.shipping_governorate_id}</span>
                                            )}
                                        </div>
                                        {whatsappLink(selectedOrder) && (
                                            <a
                                                href={whatsappLink(selectedOrder)!}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="mt-4 w-full py-3 rounded-xl bg-green-500/10 border border-green-500/30 text-green-400 text-[10px] font-black uppercase tracking-widest hover:bg-green-500/20 transition-all flex items-center justify-center gap-2"
                                            >
                                                <MessageCircle size={14} /> Message on WhatsApp
                                            </a>
                                        )}
                                    </div>
                                </div>

                                {/* Order Summary */}
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Transaction Pulse</label>
                                    <div className="bg-zinc-900/50 p-6 rounded-3xl border border-zinc-900 space-y-4">
                                        <div className="flex justify-between items-center">
                                            <span className="text-zinc-500 text-[10px] font-black uppercase tracking-widest">Subtotal</span>
                                            <span className="font-mono text-white">EGP {selectedOrder.total.toFixed(2)}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-amber-500">
                                            <span className="text-[10px] font-black uppercase tracking-widest">Total Divine Value</span>
                                            <span className="text-2xl font-mono font-black">EGP {selectedOrder.total.toFixed(2)}</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Status Control */}
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Divine Status</label>
                                    <div className="space-y-2">
                                        {['not_delivered', 'on_the_way', 'delivered', 'cancelled'].map(s => (
                                            <button
                                                key={s}
                                                onClick={() => updateStatus(selectedOrder.id, s as any)}
                                                className={`w-full p-3 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] border transition-all flex items-center justify-between ${selectedOrder.status === s
                                                    ? `${s === 'delivered' ? 'bg-green-500 text-black border-green-600' : s === 'on_the_way' ? 'bg-orange-500 text-black border-orange-600' : 'bg-red-500 text-white border-red-600'} shadow-lg`
                                                    : 'bg-zinc-900 text-zinc-600 border-zinc-800 opacity-40 hover:opacity-100'
                                                    }`}
                                            >
                                                {STATUS_LABELS[s]}
                                                {selectedOrder.status === s && <CheckCircle2 size={12} />}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Items List */}
                            <div className="space-y-6">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Manifested Arsenal</label>
                                <div className="space-y-3">
                                    {selectedOrder.items.map((item, i) => (
                                        <div key={i} className="flex items-center gap-6 bg-zinc-900/30 p-4 rounded-3xl border border-zinc-900">
                                            <div className="w-20 h-20 rounded-2xl overflow-hidden bg-zinc-900">
                                                <img src={item.image} className="w-full h-full object-cover" />
                                            </div>
                                            <div className="flex-1">
                                                <h4 className="font-bold text-white uppercase tracking-wider">{item.name}</h4>
                                                <p className="text-[10px] text-zinc-500 font-black uppercase tracking-tight">VARIANT: STANDARD</p>
                                            </div>
                                            <div className="text-right">
                                                <p className="font-mono font-black text-white">EGP {item.price.toFixed(2)}</p>
                                                <p className="text-[10px] text-zinc-500 font-black uppercase">QTY: {item.quantity}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Notes Section */}
                            <div className="space-y-4 pb-10">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Sacred Notes</label>
                                <textarea
                                    value={selectedOrder.notes || ''}
                                    onChange={(e) => saveNote(selectedOrder.id, e.target.value)}
                                    className="w-full bg-zinc-900/50 border border-zinc-900 rounded-3xl p-6 text-sm text-zinc-400 focus:border-amber-500 outline-none transition-all min-h-[150px] leading-relaxed shadow-inner"
                                    placeholder="Annotate this order's history..."
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OrderManager;
