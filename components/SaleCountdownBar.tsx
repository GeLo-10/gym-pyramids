import React, { useEffect, useState } from 'react';
import { Timer, Flame } from 'lucide-react';
import { Product } from '../types';
import { formatTimeLeft, hasCountdown, isSaleActive, timeLeftMs } from '../lib/sale';

interface SaleCountdownBarProps {
  product: Product;
  /** Compact single-line form, used in grids. */
  compact?: boolean;
  className?: string;
}

/**
 * The bar that tells a customer the sale has an end time and counts it down.
 * It only appears when the admin gave the sale an end date - a sale with no
 * date shows nothing at all.
 */
const SaleCountdownBar: React.FC<SaleCountdownBarProps> = ({ product, compact = false, className = '' }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!hasCountdown(product)) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
    // Re-check when the product itself changes, so turning a countdown on or
    // off starts and stops the ticker.
  }, [product.sale_ends_at, product.is_on_sale, product.sale_price]);

  const live = isSaleActive(product, now);
  const ms = timeLeftMs(product, now);

  if (!live || ms === null) return null;

  if (ms <= 0) {
    return (
      <div className={`flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-left ${className}`}>
        <Timer size={14} className="text-zinc-500 flex-shrink-0" />
        <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500">
          This sale has ended
        </p>
      </div>
    );
  }

  const label = formatTimeLeft(ms);

  if (compact) {
    return (
      <div className={`inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-1 ${className}`}>
        <Flame size={11} className="text-red-400" />
        <span className="text-[10px] font-black uppercase tracking-widest text-red-400">
          Sale ends in {label}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl border border-red-500/30 bg-gradient-to-l from-red-500/10 via-red-500/5 to-red-500/10 p-4 text-left ${className}`}
      dir="ltr"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center flex-shrink-0">
          <Timer size={15} className="text-red-400" />
        </div>
        <div className="min-w-0">
          <p className="text-[9px] font-black uppercase tracking-[0.2em] text-red-400">
            This sale ends in
          </p>
          <p className="text-lg font-mono font-black text-white mt-0.5 tabular-nums">{label}</p>
        </div>
      </div>
      <div className="mt-3 h-1 w-full rounded-full bg-red-500/15 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-red-500 to-amber-400 transition-all duration-1000"
          style={{ width: `${barWidth(product, now)}%` }}
        />
      </div>
    </div>
  );
};

/**
 * How much of the sale window is left, so the bar drains as the deadline
 * approaches. Capped by the longest window we can infer: if the sale started
 * less than a day ago, drain over a day; otherwise over the whole window.
 */
function barWidth(product: Product, now: number): number {
  const end = product.sale_ends_at ? new Date(product.sale_ends_at).getTime() : NaN;
  if (!Number.isFinite(end)) return 100;
  const left = Math.max(0, end - now);
  const window = left > 86400000 ? Math.max(left, 86400000) : 86400000;
  return Math.max(2, Math.min(100, (left / window) * 100));
}

export default SaleCountdownBar;
