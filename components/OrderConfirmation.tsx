import React from 'react';
import { Order } from '../types';
import { CheckCircle2, Package, MapPin, Phone, User, LogIn, UserPlus, ShoppingBag, Truck } from 'lucide-react';

interface OrderConfirmationProps {
  order: Order;
  /** True when the customer already has an account open, so no prompt is needed. */
  isSignedIn: boolean;
  onTrackOrder: () => void;
  onContinueShopping: () => void;
}

const Row = ({ icon: Icon, label, value }: { icon: any; label: string; value?: string }) => {
  if (!value) return null;
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="w-4 h-4 text-amber-500/80 flex-shrink-0 mt-0.5" size={16} />
      <div className="min-w-0">
        <p className="text-[9px] font-black uppercase tracking-widest text-zinc-600">{label}</p>
        <p className="text-[11px] font-bold text-zinc-200 break-words" dir="auto">{value}</p>
      </div>
    </div>
  );
};

/**
 * Shown the moment an order has been written to the database. It has to answer
 * three things straight away: that the order really went in, what its number
 * is, and how to follow it later.
 */
const OrderConfirmation: React.FC<OrderConfirmationProps> = ({ order, isSignedIn, onTrackOrder, onContinueShopping }) => {
  const pieces = (order.items || []).reduce((a, i) => a + (i.quantity || 0), 0);
  const location = [order.shipping_governorate, order.shipping_center, order.shipping_area].filter(Boolean).join(' · ');

  return (
    <div className="min-h-screen bg-black flex items-start justify-center px-4 py-10 sm:py-16">
      <div className="w-full max-w-2xl">
        <div className="bg-zinc-950 border border-amber-500/30 rounded-3xl overflow-hidden shadow-2xl shadow-amber-500/5">
          {/* Saved */}
          <div className="px-8 pt-10 pb-8 text-center border-b border-zinc-900">
            <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center mx-auto mb-5">
              <CheckCircle2 className="w-8 h-8 text-green-400" size={32} />
            </div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-green-400">Saved to our database</p>
            <h1 className="text-3xl sm:text-4xl font-display font-black uppercase tracking-tighter text-white mt-2">
              Order Confirmed
            </h1>
            <p className="text-zinc-500 text-xs mt-3">
              Thank you, {order.customer_name}. We have your order and it is now in our list.
            </p>

            <div className="inline-flex flex-col items-center mt-6 px-7 py-4 bg-zinc-900 border border-zinc-800 rounded-2xl">
              <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Your order number</span>
              <span className="text-2xl font-mono font-black text-amber-400 mt-1" dir="ltr">{order.id}</span>
            </div>

            <div className="grid grid-cols-3 gap-3 mt-7">
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Total</p>
                <p className="text-sm font-black text-white mt-1">EGP {Number(order.total || 0).toFixed(2)}</p>
              </div>
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Pieces</p>
                <p className="text-sm font-black text-white mt-1">{pieces}</p>
              </div>
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-xl py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Payment</p>
                <p className="text-sm font-black text-white mt-1 uppercase">{order.payment_method === 'cash' ? 'Cash' : order.payment_method}</p>
              </div>
            </div>
          </div>

          {/* What happens next */}
          <div className="px-8 py-7 border-b border-zinc-900">
            <div className="flex items-start gap-3">
              <Truck className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" size={20} />
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-white">What happens next</p>
                <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                  We will call you on {order.customer_phone} to confirm, and you can change or cancel
                  this order any time within 24 hours.
                </p>
              </div>
            </div>

            <div className="mt-5 divide-y divide-zinc-900">
              <Row icon={User} label="Name" value={order.customer_name} />
              <Row icon={Phone} label="Phone" value={order.customer_phone} />
              <Row icon={MapPin} label="Deliver to" value={[order.shipping_address, order.shipping_street, order.shipping_building, order.shipping_floor].filter(Boolean).join(', ')} />
              <Row icon={MapPin} label="Area" value={location} />
            </div>

            <div className="mt-4 bg-zinc-900/60 border border-zinc-800 rounded-xl p-3.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Items</p>
              <ul className="mt-2 space-y-1.5">
                {(order.items || []).map((i, idx) => (
                  <li key={i.id || idx} className="flex items-center gap-2.5 text-[11px]">
                    <Package className="w-3.5 h-3.5 text-zinc-600 flex-shrink-0" size={14} />
                    <span className="font-bold text-zinc-300 flex-1 truncate">{i.name}</span>
                    {(i.selected_size || i.selected_color) && (
                      <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest">
                        {[i.selected_size, i.selected_color].filter(Boolean).join(' / ')}
                      </span>
                    )}
                    <span className="text-zinc-500 font-black">x{i.quantity}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Tracking prompt */}
          <div className="px-8 py-7">
            {isSignedIn ? (
              <>
                <p className="text-xs font-black uppercase tracking-widest text-white">Track this order</p>
                <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                  You are signed in, so this order is already in your account with live delivery status.
                </p>
                <button
                  onClick={onTrackOrder}
                  className="mt-4 w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-amber-500 text-black rounded-xl text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all"
                >
                  <LogIn size={15} /> Track my order
                </button>
              </>
            ) : (
              <>
                <p className="text-xs font-black uppercase tracking-widest text-white">Want to track this order?</p>
                <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">
                  Create an account with the same phone number and this order will appear in it
                  straight away, together with its delivery status. Then log in any time to follow it,
                  change your address, or cancel within 24 hours.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  <button
                    onClick={onTrackOrder}
                    className="flex items-center justify-center gap-2 px-6 py-3.5 bg-amber-500 text-black rounded-xl text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all"
                  >
                    <UserPlus size={15} /> Create account &amp; track
                  </button>
                  <button
                    onClick={onTrackOrder}
                    className="flex items-center justify-center gap-2 px-6 py-3.5 bg-zinc-900 border border-zinc-700 text-zinc-200 rounded-xl text-xs font-black uppercase tracking-widest hover:border-amber-500/50 transition-all"
                  >
                    <LogIn size={15} /> I already have an account
                  </button>
                </div>
              </>
            )}

            <button
              onClick={onContinueShopping}
              className="mt-3 w-full flex items-center justify-center gap-2 px-6 py-3.5 text-zinc-400 hover:text-amber-400 transition-all text-xs font-black uppercase tracking-widest"
            >
              <ShoppingBag size={15} /> Continue shopping
            </button>
          </div>
        </div>

        <p className="text-center text-[9px] font-black uppercase tracking-widest text-zinc-700 mt-6">
          Keep your order number · {order.id}
        </p>
      </div>
    </div>
  );
};

export default OrderConfirmation;
