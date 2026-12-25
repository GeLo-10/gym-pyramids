import React, { useEffect, useState } from 'react';
import { CartItem, Coupon } from '../types';
import { ArrowLeft, Lock, Tag, Check, X, AlertCircle, Loader2 } from 'lucide-react';
import { dbCoupons } from '../database';
import LocationFields, { EMPTY_LOCATION, type LocationSelection } from './LocationFields';
import { effectivePrice, isSaleActive } from '../lib/sale';
import { cartLineKey } from '../lib/offers';

// Fields the customer must fill. Gold, so the required boxes are obvious.
const REQ_FIELD =
  'w-full bg-zinc-950 border border-amber-500/40 p-3 rounded text-white placeholder-zinc-600 focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 outline-none transition-colors appearance-none';
const REQ_LABEL = 'block text-xs text-amber-400 uppercase mb-1';

interface CheckoutProps {
  cart: CartItem[];
  total: number;
  /** How much the best running offer takes off. */
  offerSavings?: number;
  offerLabel?: string;
  /** productId -> free units, so the summary can show "FREE". */
  freeUnits?: Record<string, number>;
  /**
   * The signed-in account, if there is one.
   *
   * Orders are matched to an account by phone number, not by the logged-in
   * session, so a customer who types a different phone here would order
   * something they could never see in their own account. Prefilling from the
   * account and warning about a changed number closes that gap.
   */
  account?: { name: string; email: string; phone: string } | null;
  onBack: () => void;
  onSubmit: (details: any) => Promise<void>;
}

const Checkout: React.FC<CheckoutProps> = ({
  cart,
  total: subtotal,
  offerSavings = 0,
  offerLabel = '',
  freeUnits = {},
  account = null,
  onBack,
  onSubmit,
}) => {
  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponError, setCouponError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    address: '',
    building: '',
    floor: '',
    street: '',
    landmark: '',
    location: { ...EMPTY_LOCATION }
  });

  // Fill the name and phone from the account, but only into fields the customer
  // has not typed into. Overwriting something already typed on a re-render would
  // be worse than leaving it blank.
  useEffect(() => {
    if (!account) return;
    setFormData(prev => ({
      ...prev,
      fullName: prev.fullName || account.name || '',
      email: prev.email || account.email || '',
      phone: prev.phone || account.phone || ''
    }));
  }, [account?.name, account?.email, account?.phone]);

  /**
   * True when the order will land on a phone number the account cannot read.
   * Compared on digits only, because the account and the form format the same
   * number differently ("01012345678" against "0100 123 4568", say).
   */
  const phoneDigits = (value: string) => value.replace(/\D/g, '');
  const orderWillNotShowUp =
    !!account &&
    !!formData.phone &&
    !!account.phone &&
    phoneDigits(formData.phone).length >= 9 &&
    phoneDigits(formData.phone) !== phoneDigits(account.phone);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    // Guard the hierarchy here too, so a half-filled form never reaches the DB.
    const { location } = formData;
    if (!location.governorateName || !location.centerName) {
      setSubmitError('من فضلك اختر المحافظة والمدينة.');
      return;
    }
    if (!location.areaName) {
      setSubmitError('من فضلك اختر المنطقة، أو اكتبها في خانة "أخرى / غير مدرجة".');
      return;
    }

    setLoading(true);
    try {
      // Awaited so a database failure surfaces instead of vanishing.
      await onSubmit({ ...formData, coupon: appliedCoupon });
    } catch (err: any) {
      setSubmitError(
        err?.message ||
          'Could not place your order. Please check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleApplyCoupon = async () => {
    setCouponError('');
    if (!couponCode) return;

    const result = await dbCoupons.validate(couponCode, subtotal);
    if (result.valid && result.coupon) {
      setAppliedCoupon(result.coupon);
      setCouponCode('');
    } else {
      setCouponError(result.error || 'Invalid code');
    }
  };

  const discount = appliedCoupon
    ? (appliedCoupon.type === 'percentage'
      ? subtotal * (appliedCoupon.value / 100)
      : appliedCoupon.value)
    : 0;

  const total = Math.max(0, subtotal - discount - offerSavings);

  // Per line: how many of this piece the offer makes free, cheapest first.
  const freeFor = (item: CartItem) => Math.min(freeUnits[cartLineKey(item)] || 0, item.quantity);

  // Matches the pricing rule used everywhere else in the app: a product is on
  // sale when sale_price is set, and the customer pays sale_price.
  const unitPrice = (i: CartItem) => effectivePrice(i);
  const isOnSale = (i: CartItem) => isSaleActive(i) && Number(i.sale_price) < Number(i.price);

  return (
    <div className="min-h-screen pt-20 sm:pt-24 pb-12 px-4 sm:px-6 flex justify-center animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-2 gap-12">

        {/* Left: Form */}
        <div>
          <button
            onClick={onBack}
            className="flex items-center gap-2 text-zinc-500 hover:text-white transition-colors mb-8 text-xs uppercase tracking-widest"
          >
            <ArrowLeft className="w-4 h-4" />
            RETURN TO CART
          </button>

          <h1 className="text-3xl font-display font-bold mb-8 text-white text-left">
            Check Out
          </h1>

          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Shipping */}
            <div className="bg-zinc-900/50 p-6 rounded-lg border border-zinc-800">
              <h2 className="text-xl font-display mb-4 flex items-center gap-2 text-left">
                <span className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center text-xs font-bold">1</span>
                Shipping Details
              </h2>

              <div className="grid grid-cols-2 gap-4 text-left">
                <div className="col-span-2">
                  <label className={REQ_LABEL}>Full Name</label>
                  <input
                    required
                    type="text"
                    value={formData.fullName}
                    onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                    placeholder="Write your full name here"
                    className={REQ_FIELD}
                  />
                </div>
                <div className="col-span-2">
                  <label className={REQ_LABEL}>Email Address</label>
                  <input
                    required
                    type="email"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    placeholder="you@example.com"
                    className={REQ_FIELD}
                  />
                  <p className="mt-2 text-[10px] text-zinc-500 text-left">
                    We send your order confirmation and delivery updates here.
                  </p>
                </div>
                <div className="col-span-2">
                  <label className={REQ_LABEL}>Phone Number</label>
                  <input
                    required
                    type="tel"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className={orderWillNotShowUp ? REQ_FIELD + ' !border-red-500/70' : REQ_FIELD}
                  />
                  {account && !orderWillNotShowUp && (
                    <p className="mt-2 flex items-start gap-2 text-xs text-emerald-400/90 text-left">
                      <Check className="w-3.5 h-3.5 mt-px shrink-0" />
                      <span>
                        This order will show up in your account, and you will see it here when it is on
                        the way or delivered.
                      </span>
                    </p>
                  )}
                  {orderWillNotShowUp && (
                    <p className="mt-2 flex items-start gap-2 text-xs text-red-400 text-left">
                      <AlertCircle className="w-3.5 h-3.5 mt-px shrink-0" />
                      <span>
                        This number is not the one on your account ({account?.phone}), so you will not
                        be able to see this order there. Use {account?.phone} to keep track of it.
                      </span>
                    </p>
                  )}
                </div>
                <LocationFields
                  value={formData.location}
                  onChange={(location: LocationSelection) => setFormData({ ...formData, location })}
                  idPrefix="checkout"
                  fieldClassName={REQ_FIELD}
                  labelClassName={REQ_LABEL}
                />
                <div className="col-span-2">
                  <label className={REQ_LABEL}>Shipping Address</label>
                  <input
                    required
                    type="text"
                    value={formData.address}
                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                    className={REQ_FIELD}
                  />
                </div>
                <div>
                  <label className={REQ_LABEL}>Street Name</label>
                  <input
                    required
                    type="text"
                    value={formData.street}
                    onChange={e => setFormData({ ...formData, street: e.target.value })}
                    className={REQ_FIELD}
                  />
                </div>
                <div>
                  <label className={REQ_LABEL}>Building</label>
                  <input
                    required
                    type="text"
                    value={formData.building}
                    onChange={e => setFormData({ ...formData, building: e.target.value })}
                    className={REQ_FIELD}
                  />
                </div>
                <div>
                  <label className={REQ_LABEL}>Floor</label>
                  <input
                    required
                    type="text"
                    value={formData.floor}
                    onChange={e => setFormData({ ...formData, floor: e.target.value })}
                    className={REQ_FIELD}
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-500 uppercase mb-1">Special Sign <span className="text-zinc-600 normal-case">(optional)</span></label>
                  <input
                    type="text"
                    value={formData.landmark}
                    onChange={e => setFormData({ ...formData, landmark: e.target.value })}
                    className="w-full bg-zinc-950 border border-zinc-800 p-3 rounded text-white focus:border-white outline-none transition-colors"
                  />
                </div>
              </div>
            </div>

            {/* Payment */}
            <div className="bg-zinc-900/50 p-6 rounded-lg border border-zinc-800">
              <h2 className="text-xl font-display mb-4 flex items-center gap-2 text-left">
                <span className="w-6 h-6 rounded-full bg-white text-black flex items-center justify-center text-xs font-bold">2</span>
                Payment Method
              </h2>
              <div className="space-y-4 text-left">
                <div className="flex items-start gap-4 p-4 border border-zinc-500 bg-zinc-800/50 rounded">
                  <div className="mt-1">
                    <div className="w-5 h-5 rounded-full border-4 border-white flex items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-white"></div>
                    </div>
                  </div>
                  <div>
                    <span className="font-bold font-sans block mb-1 text-white">Cash on Delivery (COD)</span>
                    <span className="text-sm text-zinc-400">Payment will be collected at your doorstep upon delivery.</span>
                  </div>
                </div>
              </div>
            </div>

            {submitError && (
              <div className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-red-400 leading-relaxed text-left">{submitError}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-white text-black font-bold py-4 rounded hover:bg-zinc-200 transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving your order...
                </>
              ) : (
                `Place Order - EGP ${total.toFixed(2)}`
              )}
            </button>
          </form>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:pl-12">
          <div className="bg-zinc-950 border border-zinc-800 p-8 sticky top-24 rounded-2xl shadow-2xl text-left">
            <h3 className="font-display text-xl mb-6 border-b border-zinc-800 pb-4">
              Order Summary
            </h3>

            <div className="space-y-4 mb-6 max-h-[40vh] overflow-y-auto no-scrollbar">
              {cart.map(item => (
                <div key={item.id} className="flex gap-4">
                  <div className="w-16 h-16 bg-zinc-900 rounded overflow-hidden flex-shrink-0">
                    <img src={item.image} alt={item.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-bold text-sm text-white">{item.name}</h4>
                    <p className="text-zinc-500 text-[10px] uppercase tracking-wider">{item.category}</p>
                    {isOnSale(item) ? (
                      <div className="mt-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-500/15 border border-red-500/30">
                          <span className="text-[9px] font-black uppercase tracking-widest text-red-400">Was</span>
                          <span className="text-xs text-red-300 line-through decoration-red-500 decoration-2">
                            EGP {item.price.toFixed(2)}
                          </span>
                        </span>
                        <p className="text-sm mt-1">
                          <span className="text-amber-400 font-mono font-bold">EGP {unitPrice(item).toFixed(2)}</span>
                          <span className="text-zinc-500"> x {item.quantity}</span>
                        </p>
                      </div>
                    ) : (
                      <p className="text-zinc-400 text-sm mt-1">EGP {unitPrice(item).toFixed(2)} x {item.quantity}</p>
                    )}
                    {freeFor(item) > 0 && (
                      <p className="text-[10px] font-black uppercase tracking-widest text-green-400 mt-1">
                        {freeFor(item)} free from this offer
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    {isOnSale(item) && (
                      <p className="text-zinc-600 font-mono text-[11px] line-through decoration-red-500/60">
                        EGP {(item.price * item.quantity).toFixed(2)}
                      </p>
                    )}
                    {freeFor(item) > 0 ? (
                      <p className="font-mono text-green-400">
                        EGP {(unitPrice(item) * (item.quantity - freeFor(item))).toFixed(2)}
                      </p>
                    ) : (
                      <p className="font-mono text-white">EGP {(unitPrice(item) * item.quantity).toFixed(2)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-4 border-t border-zinc-800 pt-6">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="DISCOUNT CODE"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  className="flex-1 bg-zinc-900 border border-zinc-800 p-3 rounded text-xs font-bold uppercase tracking-widest focus:border-white outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  className="px-6 bg-zinc-800 text-white text-[10px] font-black uppercase tracking-widest rounded hover:bg-zinc-700 transition-all border border-zinc-700"
                >
                  Apply
                </button>
              </div>
              {couponError && <p className="text-[10px] text-red-500 font-bold uppercase tracking-widest pl-1">{couponError}</p>}
              {appliedCoupon && (
                <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                  <div className="flex items-center gap-2">
                    <Tag className="w-3 h-3 text-green-500" />
                    <span className="text-[10px] font-black text-green-500 uppercase tracking-widest">{appliedCoupon.code} Applied</span>
                  </div>
                  <button onClick={() => setAppliedCoupon(null)} className="text-green-500/60 hover:text-green-500">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 border-t border-zinc-800 pt-4 text-sm mt-6">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span>EGP {subtotal.toFixed(2)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-green-500">
                  <span>Discount</span>
                  <span>-EGP {discount.toFixed(2)}</span>
                </div>
              )}
              {offerSavings > 0 && (
                <div className="flex justify-between text-amber-400">
                  <span className="truncate" title={offerLabel}>{offerLabel || 'Offer'}</span>
                  <span className="font-black">-{offerSavings.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-zinc-400">
                <span>Shipping</span>
                <span>FREE</span>
              </div>
              <div className="flex justify-between text-white font-bold text-lg pt-2 border-t border-zinc-800 mt-2">
                <span>Total</span>
                <span>EGP {total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
};

export default Checkout;