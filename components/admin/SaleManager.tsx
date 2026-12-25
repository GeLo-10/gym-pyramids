import React, { useState } from 'react';
import { Tag, Search, Percent, Timer, TimerOff, CalendarClock } from 'lucide-react';
import { Product } from '../../types';
import { fromDateTimeLocal, inHours, isSaleActive, timeLeftMs, toDateTimeLocal, formatTimeLeft } from '../../lib/sale';
import DraftNumber from './DraftNumber';

interface SaleManagerProps {
  products: Product[];
  onUpdate: (products: Product[]) => void;
}

const QUICK = [
  { label: '24h', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '1 week', hours: 168 },
  { label: '1 month', hours: 720 },
];

const SaleManager: React.FC<SaleManagerProps> = ({ products, onUpdate }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [openTimer, setOpenTimer] = useState<string | null>(null);

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const onSaleCount = products.filter(p => p.is_on_sale).length;
  const timedCount = products.filter(p => isSaleActive(p) && p.sale_ends_at).length;

  const patch = (productId: string, changes: Partial<Product>) =>
    onUpdate(products.map(p => (p.id === productId ? { ...p, ...changes } : p)));

  // The price a sale suggests when the admin flips the switch on. Only used
  // when there is no price of their own yet.
  const suggestedSalePrice = (p: Product) => Math.round(p.price * 0.8 * 100) / 100;

  // The switch and the price are two views of the same thing, so neither one
  // can leave the other half finished. Turning a sale on gives it a price if
  // it has none; turning it off keeps the price so it is not typed again.
  // The deadline is only cleared when the price is gone, so a sale that is
  // paused and restarted keeps its timer.
  const toggleSale = (productId: string, is_on_sale: boolean) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    patch(productId, {
      is_on_sale,
      ...(is_on_sale
        ? { sale_price: product.sale_price && product.sale_price > 0
              ? product.sale_price
              : suggestedSalePrice(product) }
        : { sale_ends_at: product.sale_price ? product.sale_ends_at : null })
    });
  };

  // Typing a price switches the sale on by itself, and clearing the box
  // switches it off and takes the deadline with it.
  //
  // Prices are kept to two decimals so the box and the percentage box always
  // agree about what the customer pays.
  const updateSalePrice = (productId: string, sale_price: number) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    const clean = Math.round(sale_price * 100) / 100;
    patch(productId, {
      sale_price: clean > 0 ? clean : undefined,
      is_on_sale: clean > 0,
      ...(clean > 0 ? {} : { sale_ends_at: null })
    });
  };

  // A percentage off, worked out into the price the customer actually pays.
  //
  // Two decimals, not whole pounds. Rounding to whole pounds made the
  // percentage box lie: type 15 on a 50 EGP shirt and the price came out 43,
  // which reads back as 14. Worse, on a cheap product a small discount
  // rounded back up to the full price and the sale was wiped. Two decimals is
  // what the sale price box already accepts, so the two fields agree.
  //
  // The one rule: never a price at or above the regular price, and never
  // below zero, so the shop can never sell at a loss by accident.
  const applyDiscount = (productId: string, percent: number) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    const off = Math.max(0, Math.min(99, percent));
    const salePrice = Math.max(0, Math.round(product.price * (1 - off / 100) * 100) / 100);
    if (salePrice <= 0 || salePrice >= product.price) {
      updateSalePrice(productId, 0);
      return;
    }
    updateSalePrice(productId, salePrice);
  };

  // A deadline only makes sense while there is a discount to end, so setting
  // one turns the sale on too.
  const setEnd = (productId: string, value: string) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    patch(productId, {
      sale_ends_at: fromDateTimeLocal(value),
      ...(product.sale_price && product.sale_price > 0 ? { is_on_sale: true } : {})
    });
  };

  const clearEnd = (productId: string) => patch(productId, { sale_ends_at: null });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20">
            <Percent className="text-red-500" size={20} />
          </div>
          <div>
            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Sale Items</h3>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">
              {onSaleCount} of {products.length} on sale &middot; {timedCount} with a countdown &middot; type a price to switch a sale on
            </p>
            <p className="text-[10px] text-zinc-600 uppercase tracking-tight mt-1">
              Press Enter or click away to save &middot; End time is optional &mdash; leave it as &ldquo;No end time&rdquo; to run the sale until you stop it &middot; type a discount % and the price is worked out for you
            </p>
          </div>
        </div>
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
          <input
            type="text"
            placeholder="Filter products..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-amber-500 transition-all"
          />
        </div>
      </div>

      <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-zinc-900 bg-zinc-900/20">
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Product</th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Category</th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Regular Price</th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Sale Price</th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">
                Discount % <span className="normal-case text-zinc-600 font-normal">or type the price</span>
              </th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Ends In</th>
              <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">On Sale</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map(product => {
              const discount = product.sale_price && product.price > 0
                ? Math.round((1 - product.sale_price / product.price) * 100)
                : 0;

              return (
                <tr
                  key={product.id}
                  className={`border-b border-zinc-900 transition-colors ${product.is_on_sale ? 'bg-red-500/5 hover:bg-red-500/10' : 'hover:bg-zinc-900/10'}`}
                >
                  <td className="p-5">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden">
                        <img src={product.image} className="w-full h-full object-cover" alt="" />
                      </div>
                      <div>
                        <p className="font-bold text-sm uppercase tracking-wider">{product.name}</p>
                        <p className="text-[10px] text-zinc-500 font-mono tracking-tighter">{product.id.slice(0, 8)}...</p>
                      </div>
                    </div>
                  </td>
                  <td className="p-5">
                    <span className="px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-full text-[10px] font-black uppercase tracking-widest text-zinc-400">
                      {product.category}
                    </span>
                  </td>
                  <td className="p-5 font-mono text-sm text-zinc-400">
                    EGP {product.price ? product.price.toFixed(2) : '0.00'}
                  </td>
                  <td className="p-5">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-amber-500 font-mono text-xs">EGP</span>
                      <DraftNumber
                        value={product.sale_price || 0}
                        min={0}
                        step="0.01"
                        placeholder="None"
                        onCommit={(n) => updateSalePrice(product.id, n)}
                        title={product.is_on_sale ? 'On sale. Clear the box to end the sale.' : 'Type a price to put this on sale. Press Enter to save.'}
                        className={`w-28 bg-zinc-900 border rounded-lg py-2 pl-12 pr-3 text-sm font-mono focus:outline-none transition-all ${
                          product.is_on_sale
                            ? 'border-amber-500/30 text-amber-500 focus:border-amber-500'
                            : 'border-zinc-800 text-zinc-500 focus:border-zinc-500'
                        }`}
                      />
                    </div>
                  </td>
                  <td className="p-5">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-red-400 font-mono text-xs">%</span>
                      <DraftNumber
                        value={discount}
                        min={0}
                        max={99}
                        step={1}
                        placeholder="Off"
                        onCommit={(n) => (n > 0 ? applyDiscount(product.id, n) : updateSalePrice(product.id, 0))}
                        title="Type a percentage off, for example 10 or 20. The sale price is worked out for you. Press Enter to save."
                        className={`w-24 bg-zinc-900 border rounded-lg py-2 pl-9 pr-3 text-sm font-mono focus:outline-none transition-all ${
                          discount > 0
                            ? 'border-red-500/30 text-red-400 focus:border-red-500'
                            : 'border-zinc-800 text-zinc-500 focus:border-zinc-500'
                        }`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {[10, 20, 25, 50].map(pct => (
                        <button
                          key={pct}
                          onClick={() => applyDiscount(product.id, pct)}
                          className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest transition-colors border ${
                            discount === pct
                              ? 'bg-red-500/10 border-red-500/30 text-red-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-red-500/30 hover:text-red-400'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </td>
                  <td className="p-5">
                    {product.sale_price && product.sale_price > 0 ? (
                      <div className="min-w-[240px]">
                        {openTimer === product.id ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1.5">
                              {QUICK.map(q => (
                                <button
                                  key={q.label}
                                  onClick={() => setEnd(product.id, inHours(q.hours))}
                                  className="px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-zinc-300 hover:border-amber-500/60 hover:text-amber-400 transition-all"
                                >
                                  {q.label}
                                </button>
                              ))}
                            </div>
                            <input
                              type="datetime-local"
                              value={toDateTimeLocal(product.sale_ends_at)}
                              onChange={e => setEnd(product.id, e.target.value)}
                              className="w-full bg-zinc-900 border border-amber-500/30 rounded-lg px-3 py-2 text-xs focus:border-amber-500 focus:outline-none text-white"
                            />
                            <div className="flex gap-2">
                              <button
                                onClick={() => setOpenTimer(null)}
                                className="px-3 py-1 rounded-md bg-amber-500 text-black text-[9px] font-black uppercase tracking-widest"
                              >
                                Done
                              </button>
                              {product.sale_ends_at && (
                                <button
                                  onClick={() => clearEnd(product.id)}
                                  className="px-3 py-1 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-400 text-[9px] font-black uppercase tracking-widest hover:text-white"
                                >
                                  No end time
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setOpenTimer(product.id)}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 transition-all text-left"
                          >
                            {product.sale_ends_at ? (
                              <>
                                <CalendarClock size={14} className="text-amber-500 flex-shrink-0" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                                  {isSaleActive(product) ? formatTimeLeft(timeLeftMs(product) || 0) : 'Ended'}
                                </span>
                              </>
                            ) : (
                              <>
                                <TimerOff size={14} className="text-zinc-500 flex-shrink-0" />
                                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
                                  No end time
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-zinc-700 text-xs font-mono">&mdash;</span>
                    )}
                  </td>
                  <td className="p-5">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => toggleSale(product.id, !product.is_on_sale)}
                        title={product.is_on_sale
                          ? 'Pause the sale. The price is kept, so switching back on is instant.'
                          : 'Put this on sale. A price of 20% off is suggested if the box is empty.'}
                        className={`relative w-12 h-6 rounded-full transition-all duration-300 flex-shrink-0 ${product.is_on_sale ? 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]' : 'bg-zinc-800'}`}
                      >
                        <span
                          className={`absolute top-0.5 w-5 h-5 rounded-full transition-all duration-300 ${product.is_on_sale ? 'left-[26px] bg-black' : 'left-0.5 bg-zinc-500'}`}
                        />
                      </button>
                      <span className={`text-[9px] font-black uppercase tracking-widest ${product.is_on_sale ? 'text-amber-500' : 'text-zinc-600'}`}>
                        {product.is_on_sale ? 'On sale' : 'Not on sale'}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {onSaleCount === 0 && (
        <div className="py-16 text-center border border-zinc-900 rounded-3xl bg-zinc-950/20">
          <Tag className="w-10 h-10 text-zinc-800 mx-auto mb-4 opacity-50" />
          <p className="text-zinc-600 font-display tracking-widest uppercase text-sm">No items on sale yet</p>
          <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Toggle products above to put them on sale</p>
        </div>
      )}

      <div className="flex items-start gap-3 p-4 rounded-2xl border border-zinc-900 bg-zinc-950/40">
        <Timer size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
        <p className="text-[11px] leading-relaxed text-zinc-400 text-left">
          <span className="text-zinc-200 font-bold">Countdown is optional.</span> Leave a sale on
          &ldquo;No end time&rdquo; and the discount runs until you switch it off. Set an end time
          and the product page shows a countdown bar; when it reaches zero the price goes back to the
          regular price automatically, in the shop, the cart, at checkout, and in the database.
        </p>
      </div>
    </div>
  );
};

export default SaleManager;
