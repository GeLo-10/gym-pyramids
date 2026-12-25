import React, { useState } from 'react';
import { Order, OrderItem } from '../types';
import { Phone, Mail, Lock, LogOut, ShoppingBag, UserIcon, ArrowLeft, AlertCircle, Loader2, MapPin, Crown, PackageCheck, Pencil, Trash2, Clock, X, Save } from 'lucide-react';
import LocationFields, { EMPTY_LOCATION, type LocationSelection } from './LocationFields';

export interface CustomerSession {
  id: string;
  name: string;
  email: string;
  phone: string;
  /**
   * Private token issued by the database when the account was created. It is
   * the key that lets this customer read their own orders - knowing the phone
   * number alone is not enough. Treat it like a password.
   */
  token: string;
}

export interface OrderEditFields {
  customer_phone?: string;
  shipping_address?: string;
  shipping_street?: string;
  shipping_building?: string;
  shipping_floor?: string;
  shipping_landmark?: string;
  shipping_governorate?: string;
  shipping_governorate_id?: string;
  shipping_center?: string;
  shipping_center_id?: string;
  shipping_area?: string;
  shipping_area_id?: string;
  /** The items on the order. The database recalculates the total from these. */
  items?: OrderItem[];
}

interface CustomerPortalProps {
  account: CustomerSession | null;
  orders: Order[];
  onLogin: (identifier: string, password: string) => Promise<void>;
  onSignup: (name: string, email: string, phone: string, password: string) => Promise<void>;
  onLogout: () => void;
  onContinueShopping: () => void;
  canModifyOrder: (order: Order) => boolean;
  onUpdateOrder: (orderId: string, updates: OrderEditFields) => Promise<void>;
  onDeleteOrder: (orderId: string) => Promise<void>;
}

const STATUS_STEPS = [
  { key: 'not_delivered', label: 'Not Delivered', dot: 'bg-red-500', text: 'text-red-400' },
  { key: 'on_the_way', label: 'On the Way', dot: 'bg-orange-500', text: 'text-orange-400' },
  { key: 'delivered', label: 'Delivered', dot: 'bg-green-500', text: 'text-green-400' }
] as const;

const STATUS_TEXT: Record<string, { label: string; text: string }> = {
  not_delivered: { label: 'Not Delivered', text: 'We are preparing your order. It will ship soon.' },
  on_the_way: { label: 'On the Way', text: 'Your order is out for delivery.' },
  delivered: { label: 'Delivered', text: 'Your order was delivered. Enjoy!' },
  cancelled: { label: 'Cancelled', text: 'This order was cancelled.' }
};

const EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

const msLeft = (createdAt: string) => EDIT_WINDOW_MS - (Date.now() - new Date(createdAt).getTime());

const formatCountdown = (ms: number) => {
  if (ms <= 0) return null;
  const totalMinutes = Math.floor(ms / 60000);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return h > 0 ? `${h}h ${m}m left` : `${m}m left`;
};

const CustomerPortal: React.FC<CustomerPortalProps> = ({
  account,
  orders,
  onLogin,
  onSignup,
  onLogout,
  onContinueShopping,
  canModifyOrder,
  onUpdateOrder,
  onDeleteOrder
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  // One box serves both: at sign-up it holds the email address, at log-in it
  // holds either the email address or the phone number.
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edit / delete self-service state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<OrderEditFields>({});
  // Working copy of the items so the customer can change quantities or drop a
  // piece. Prices are never edited here - only how many of each item there are.
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [editLocation, setEditLocation] = useState<LocationSelection>({ ...EMPTY_LOCATION });
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Legacy orders stored the city as the last comma-separated part of
  // shipping_address ("Maadi, 3rd Floor, Cairo"). Split it back out.
  const splitAddress = (full: string) => {
    const m = (full || '').match(/^(.*),\s*([^,]+)$/);
    if (!m) return { address: full || '', city: '' };
    const [, address, city] = m;
    return { address: address.trim(), city: city.trim() };
  };

  const openEdit = (o: Order) => {
    setEditingId(o.id);
    setActionError(null);
    setConfirmDeleteId(null);

    // Current orders keep the location in dedicated columns and store the main
    // address on its own. Older ones only have "..., City" in shipping_address,
    // and the two-level build stored city / district.
    const hasHierarchy = !!o.shipping_governorate;
    const legacy = hasHierarchy
      ? { address: o.shipping_address || '', city: '' }
      : splitAddress(o.shipping_address || '');

    const governorateName = o.shipping_governorate || o.shipping_city || legacy.city;
    const areaName = o.shipping_area || o.shipping_district || '';

    setEditForm({
      customer_phone: o.customer_phone || '',
      shipping_address: legacy.address,
      shipping_street: o.shipping_street || '',
      shipping_building: o.shipping_building || '',
      shipping_floor: o.shipping_floor || '',
      shipping_landmark: o.shipping_landmark || ''
    });
    setEditItems((o.items || []).map(i => ({ ...i })));
    // Ids resolve themselves in LocationFields once the dataset loads, so a
    // legacy free-text city still lands on the right governorate.
    setEditLocation({
      ...EMPTY_LOCATION,
      governorateId: o.shipping_governorate_id || '',
      governorateName,
      centerId: o.shipping_center_id || '',
      centerName: o.shipping_center || '',
      areaId: o.shipping_area_id || '',
      areaName,
      areaIsCustom: !o.shipping_area_id && !!areaName
    });
  };

  const closeEdit = () => {
    setEditingId(null);
    setActionError(null);
  };

  const submitEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setActionError(null);

    const phone = (editForm.customer_phone || '').trim();
    const address = (editForm.shipping_address || '').trim();
    const street = (editForm.shipping_street || '').trim();
    const building = (editForm.shipping_building || '').trim();
    const floor = (editForm.shipping_floor || '').trim();
    const landmark = (editForm.shipping_landmark || '').trim();
    const { governorateName, centerName, areaName, governorateId, centerId, areaId } = editLocation;

    if (!/^0?1[0125]\d{8}$/.test(phone.replace(/[\s-]/g, ''))) {
      setActionError('Please enter a valid Egyptian phone number.');
      return;
    }
    if (!address || !street || !building || !floor) {
      setActionError('Address, street, building and floor are all required.');
      return;
    }
    if (!governorateName || !centerName) {
      setActionError('من فضلك اختر المحافظة والمدينة.');
      return;
    }
    if (!areaName) {
      setActionError('من فضلك اختر المنطقة، أو اكتبها في خانة "أخرى / غير مدرجة".');
      return;
    }
    if (editItems.length === 0) {
      setActionError('Your order needs at least one item. To cancel it completely, use Delete instead.');
      return;
    }

    setActionLoading(true);
    try {
      await onUpdateOrder(editingId, {
        items: editItems,
        customer_phone: phone,
        shipping_governorate: governorateName,
        shipping_governorate_id: governorateId,
        shipping_center: centerName,
        shipping_center_id: centerId,
        shipping_area: areaName,
        shipping_area_id: areaId,
        shipping_address: address,
        shipping_street: street,
        shipping_building: building,
        shipping_floor: floor,
        shipping_landmark: landmark
      });
      setEditingId(null);
    } catch (err: any) {
      setActionError(err.message || 'Could not update the order.');
    } finally {
      setActionLoading(false);
    }
  };

  const doDelete = async (orderId: string) => {
    setActionError(null);
    setActionLoading(true);
    try {
      await onDeleteOrder(orderId);
      setConfirmDeleteId(null);
    } catch (err: any) {
      setActionError(err.message || 'Could not delete the order.');
    } finally {
      setActionLoading(false);
    }
  };

  const switchMode = (m: 'login' | 'signup') => {
    setMode(m);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup' && password.length < 6) {
      setError('Your password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        await onSignup(name.trim(), email.trim(), phone.trim(), password);
      } else {
        await onLogin(email.trim(), password);
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // ---- Account view (logged in) ----
  if (account) {
    return (
      <div className="min-h-screen pt-20 sm:pt-24 pb-12 px-4 sm:px-6 flex flex-col justify-start animate-in fade-in zoom-in-95 duration-300">
        <div className="max-w-4xl mx-auto w-full">
          <div className="flex flex-col md:flex-row items-center md:items-end justify-between gap-6 mb-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center border border-amber-500/30 shadow-[0_0_30px_rgba(245,158,11,0.15)]">
                <UserIcon className="text-amber-500 w-8 h-8" />
              </div>
              <div>
                <p className="text-[10px] text-amber-500 font-black uppercase tracking-widest">Member</p>
                <h1 className="text-2xl md:text-4xl font-black text-white font-display">Hello, {account.name}</h1>
                <p className="text-zinc-500 text-sm font-mono mt-1">
                  {account.email && <span className="block">{account.email}</span>}
                  <span className="block">{account.phone}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onContinueShopping}
                className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-300 hover:border-amber-500/40 hover:text-amber-400 transition-all"
              >
                <ShoppingBag size={14} /> Continue Shopping
              </button>
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-4 py-2.5 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase tracking-widest text-red-400 hover:border-red-500/40 transition-all"
              >
                <LogOut size={14} /> Log Out
              </button>
            </div>
          </div>

          <div className="border-t border-zinc-900 pt-10">
            <div className="flex items-center gap-3 mb-8">
              <PackageCheck className="text-amber-500" size={20} />
              <h2 className="text-lg font-display font-black uppercase tracking-tighter text-white">Your Orders</h2>
              <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/30 rounded-full text-[9px] font-black uppercase tracking-widest text-amber-400">
                {orders.length} {orders.length === 1 ? 'Order' : 'Orders'}
              </span>
            </div>

            {orders.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-14 text-center">
                <PackageCheck className="w-10 h-10 text-zinc-700 mx-auto mb-4" />
                <p className="text-zinc-500 text-xs font-black uppercase tracking-widest">No orders yet.</p>
                <p className="text-zinc-800 text-[10px] font-bold uppercase tracking-widest mt-2">
                  Orders placed with this phone number appear here, including any you
                  made before creating your account.
                </p>
                <button
                  onClick={onContinueShopping}
                  className="mt-6 px-6 py-3 bg-amber-500 text-black rounded-xl text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all"
                >
                  Start Shopping
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {orders.map((o) => {
                  const info = STATUS_TEXT[o.status] || STATUS_TEXT.not_delivered;
                  const currentIdx = STATUS_STEPS.findIndex((s) => s.key === o.status);
                  const isCancelled = o.status === 'cancelled';

                  return (
                    <div key={o.id} className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden hover:border-amber-500/30 transition-all duration-300">
                      <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-900 bg-zinc-900/20">
                        <div>
                          <p className="text-[9px] text-zinc-500 font-black uppercase tracking-widest">Order #{o.id.slice(0, 8).toUpperCase()}</p>
                          <p className="text-[10px] text-zinc-600 font-mono mt-1">
                            {new Date(o.created_at).toLocaleDateString()} · {new Date(o.created_at).toLocaleTimeString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className={`px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${
                            o.status === 'delivered' ? 'bg-green-500/10 text-green-400 border-green-500/30'
                              : o.status === 'on_the_way' ? 'bg-orange-500/10 text-orange-400 border-orange-500/30'
                                : 'bg-red-500/10 text-red-400 border-red-500/30'
                          }`}>
                            {info.label}
                          </span>
                          <span className="text-lg font-mono font-black text-white">EGP {o.total.toFixed(2)}</span>
                        </div>
                      </div>

                      {/* Edit / Delete — only inside the 24h window */}
                      {canModifyOrder(o) && editingId !== o.id && (
                        <div className="px-5 py-3 border-b border-zinc-900 bg-amber-500/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-widest text-amber-500/90">
                            <Clock size={12} />
                            {formatCountdown(msLeft(o.created_at)) || 'Window closed'} to change or cancel this order
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openEdit(o)}
                              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 border border-amber-500/30 rounded-lg text-[9px] font-black uppercase tracking-widest text-amber-400 hover:bg-amber-500 hover:text-black transition-all"
                            >
                              <Pencil size={11} /> Edit
                            </button>
                            <button
                              onClick={() => { setConfirmDeleteId(o.id); setActionError(null); }}
                              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 border border-red-500/30 rounded-lg text-[9px] font-black uppercase tracking-widest text-red-400 hover:bg-red-500 hover:text-white transition-all"
                            >
                              <Trash2 size={11} /> Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {confirmDeleteId === o.id && (
                        <div className="px-5 py-4 border-b border-red-500/30 bg-red-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <p className="text-[10px] font-bold text-red-400">
                            Delete this order permanently? Stock will be returned.
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={actionLoading}
                              className="px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-[9px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all"
                            >
                              Keep It
                            </button>
                            <button
                              onClick={() => doDelete(o.id)}
                              disabled={actionLoading}
                              className="flex items-center gap-1.5 px-3 py-2 bg-red-500 text-white rounded-lg text-[9px] font-black uppercase tracking-widest hover:bg-red-400 transition-all disabled:opacity-50"
                            >
                              {actionLoading ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />}
                              Yes, Delete
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 3-step delivery tracker */}
                      <div className="p-5 border-b border-zinc-900">
                        <div className="flex items-center justify-between gap-2">
                          {STATUS_STEPS.map((step, i) => {
                            const reached = !isCancelled && currentIdx >= i;
                            const isCurrent = !isCancelled && currentIdx === i;
                            return (
                              <React.Fragment key={step.key}>
                                {i > 0 && (
                                  <div className={`flex-1 h-0.5 ${reached ? step.dot : 'bg-zinc-800'}`}></div>
                                )}
                                <div className="flex flex-col items-center gap-2 w-20">
                                  <div className={`w-4 h-4 rounded-full ${reached ? step.dot : 'bg-zinc-800'} ${isCurrent ? `animate-pulse ring-4 ring-offset-2 ring-offset-zinc-950 ${step.text.replace('text-', 'ring-')}/30` : ''}`}></div>
                                  <span className={`text-[8px] font-black uppercase tracking-widest text-center ${reached ? step.text : 'text-zinc-600'}`}>
                                    {step.label}
                                  </span>
                                </div>
                              </React.Fragment>
                            );
                          })}
                        </div>
                        <p className="text-center text-[10px] text-zinc-500 font-bold uppercase tracking-widest mt-4">
                          {info.text}
                        </p>
                      </div>

                      <div className="p-5 space-y-3">
                        {o.items.map((item) => (
                          <div key={item.id} className="flex items-center gap-4">
                            <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900 flex-shrink-0">
                              <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold text-white truncate">{item.name}</p>
                              <p className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest mt-0.5">
                                {item.quantity} × EGP {item.price.toFixed(2)}
                                {item.selected_size && ` · Size ${item.selected_size}`}
                              </p>
                            </div>
                          </div>
                        ))}
                        {o.shipping_address && (
                          <div className="flex items-start gap-2 pt-3 border-t border-zinc-900 text-[9px] text-zinc-500 font-bold uppercase tracking-widest">
                            <MapPin size={12} className="mt-0.5 shrink-0" />
                            <span>{o.shipping_address}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Edit order modal — 24h window only */}
        {editingId && (
          <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-lg bg-zinc-950 border border-amber-500/30 rounded-3xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-500/10 rounded-xl flex items-center justify-center border border-amber-500/30">
                    <Pencil className="text-amber-500" size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-widest text-white">Edit Order</h3>
                    <p className="text-[9px] text-amber-500 font-black uppercase tracking-widest mt-0.5">
                      {(() => {
                        const target = orders.find(o => o.id === editingId);
                        const left = target ? formatCountdown(msLeft(target.created_at)) : null;
                        return left || 'Window closed';
                      })()}
                    </p>
                  </div>
                </div>
                <button
                  onClick={closeEdit}
                  disabled={actionLoading}
                  className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-500 hover:text-white transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {actionError && (
                <div className="mb-5 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-2">
                  <AlertCircle className="text-red-400 w-4 h-4 flex-shrink-0 mt-0.5" size={16} />
                  <span className="text-[10px] text-red-400 font-bold">{actionError}</span>
                </div>
              )}

              <form onSubmit={submitEdit} className="space-y-4">
                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Phone Number</label>
                  <input
                    type="tel"
                    required
                    value={editForm.customer_phone || ''}
                    onChange={(e) => setEditForm(f => ({ ...f, customer_phone: e.target.value }))}
                    placeholder="01xxxxxxxxx"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Items in this order</label>
                    <span className="text-[9px] font-black uppercase tracking-widest text-amber-400">
                      EGP {editItems.reduce((a, i) => a + (i.price || 0) * (i.quantity || 0), 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {editItems.map((it, idx) => (
                      <div key={it.id || idx} className="flex items-center gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-2.5">
                        {it.image ? (
                          <img src={it.image} alt={it.name} className="w-10 h-10 object-cover rounded-lg bg-zinc-800 flex-shrink-0" />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-zinc-800 flex-shrink-0" />
                        )}

                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-bold text-white truncate">{it.name}</p>
                          <p className="text-[9px] text-zinc-500 font-black uppercase tracking-widest mt-0.5">
                            EGP {it.price?.toFixed(2)}
                            {it.selected_size ? ` · ${it.selected_size}` : ''}
                            {it.selected_color ? ` · ${it.selected_color}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditItems(list => list.map((x, i) => i === idx ? { ...x, quantity: Math.max(1, (x.quantity || 1) - 1) } : x))}
                            className="w-7 h-7 rounded-lg bg-zinc-800 border border-zinc-700 text-white font-black text-sm leading-none hover:border-amber-500 transition-all"
                            aria-label="Decrease quantity"
                          >
                            −
                          </button>
                          <span className="w-6 text-center text-[11px] font-black text-white">{it.quantity}</span>
                          <button
                            type="button"
                            onClick={() => setEditItems(list => list.map((x, i) => i === idx ? { ...x, quantity: (x.quantity || 1) + 1 } : x))}
                            className="w-7 h-7 rounded-lg bg-zinc-800 border border-zinc-700 text-white font-black text-sm leading-none hover:border-amber-500 transition-all"
                            aria-label="Increase quantity"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditItems(list => list.filter((_, i) => i !== idx))}
                            className="w-7 h-7 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 font-black text-sm leading-none hover:bg-red-500 hover:text-white transition-all"
                            aria-label="Remove item"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {editItems.length === 0 && (
                    <p className="text-[10px] text-red-400 font-bold p-3 bg-red-500/10 border border-red-500/30 rounded-xl">
                      All items were removed. Put one back, or use Delete to cancel the whole order.
                    </p>
                  )}
                </div>

                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Main Address</label>
                  <input
                    type="text"
                    required
                    value={editForm.shipping_address || ''}
                    onChange={(e) => setEditForm(f => ({ ...f, shipping_address: e.target.value }))}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Street</label>
                    <input
                      type="text"
                      required
                      value={editForm.shipping_street || ''}
                      onChange={(e) => setEditForm(f => ({ ...f, shipping_street: e.target.value }))}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Building</label>
                    <input
                      type="text"
                      required
                      value={editForm.shipping_building || ''}
                      onChange={(e) => setEditForm(f => ({ ...f, shipping_building: e.target.value }))}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Floor</label>
                    <input
                      type="text"
                      required
                      value={editForm.shipping_floor || ''}
                      onChange={(e) => setEditForm(f => ({ ...f, shipping_floor: e.target.value }))}
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <LocationFields
                    value={editLocation}
                    onChange={setEditLocation}
                    idPrefix="edit"
                    labelClassName="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5"
                    fieldClassName="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                  />
                </div>

                <div>
                  <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">
                    Special Sign / Landmark <span className="text-zinc-700 normal-case">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.shipping_landmark || ''}
                    onChange={(e) => setEditForm(f => ({ ...f, shipping_landmark: e.target.value }))}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 text-sm focus:border-amber-500 outline-none transition-all text-white"
                  />
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeEdit}
                    disabled={actionLoading}
                    className="flex-1 py-3.5 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex-1 py-3.5 bg-amber-500 text-black rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-amber-400 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {actionLoading ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- Login / Sign up view (not logged in) ----
  return (
    <div className="min-h-screen pt-24 sm:pt-28 pb-12 px-4 sm:px-6 flex flex-col justify-start animate-in fade-in zoom-in-95 duration-300">
      <div className="max-w-md mx-auto w-full">
        <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-56 h-56 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

          <button
            onClick={onContinueShopping}
            className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors text-[10px] uppercase tracking-widest font-black mb-6"
          >
            <ArrowLeft size={14} /> Back to Store
          </button>

          <div className="flex flex-col items-center text-center mb-8 relative">
            <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center mb-4 border border-amber-500/30 shadow-[0_0_30px_rgba(245,158,11,0.15)]">
              <Crown className="text-amber-500 w-8 h-8" />
            </div>
            <h2 className="text-2xl font-display font-black text-white tracking-tighter">
              {mode === 'login' ? 'Welcome Back' : 'Create Account'}
            </h2>
            <p className="text-zinc-600 text-[10px] font-black uppercase tracking-widest mt-2">
              {mode === 'login' ? 'Log in to track your orders' : 'Sign up to track your orders'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-900 rounded-xl border border-zinc-800 mb-6">
            <button
              onClick={() => switchMode('login')}
              className={`py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${mode === 'login' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
            >
              Log In
            </button>
            <button
              onClick={() => switchMode('signup')}
              className={`py-2.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${mode === 'signup' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="mb-5 p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-start gap-3">
              <AlertCircle className="text-red-400 w-4 h-4 flex-shrink-0 mt-0.5" size={16} />
              <span className="text-xs text-red-400 font-bold">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Your Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={16} />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ahmed Khalil"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all shadow-inner text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">
                {mode === 'signup' ? 'Email Address' : 'Email or Phone Number'}
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={16} />
                <input
                  type={mode === 'signup' ? 'email' : 'text'}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={mode === 'signup' ? 'you@example.com' : 'Email or 01xxxxxxxxx'}
                  autoComplete={mode === 'signup' ? 'email' : 'username'}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all shadow-inner text-white"
                />
              </div>
              {mode === 'signup' && (
                <p className="mt-2 text-[10px] text-zinc-600 leading-relaxed">
                  We use this to send your order confirmation and delivery updates.
                </p>
              )}
            </div>

            {mode === 'signup' && (
              <div>
                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Phone Number</label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={16} />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01xxxxxxxxx"
                    autoComplete="tel"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all shadow-inner text-white"
                  />
                </div>
                <p className="mt-2 text-[10px] text-zinc-600 leading-relaxed">
                  This is the number your orders are linked to, so you can track them.
                </p>
              </div>
            )}

            <div>
              <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" size={16} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all shadow-inner text-white"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-amber-500 text-black rounded-xl font-black uppercase tracking-widest text-sm hover:bg-amber-400 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <><Loader2 size={16} className="animate-spin" /> Please Wait...</>
              ) : mode === 'login' ? (
                <>Log In</>
              ) : (
                <>Create Account</>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-[9px] text-zinc-700 font-bold uppercase tracking-widest">
            Shopping without an account? You can still check out as a guest.
          </p>
        </div>
      </div>
    </div>
  );
};

export default CustomerPortal;
