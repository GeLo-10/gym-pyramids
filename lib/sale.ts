import { Product } from '../types';

/** Does this product have a sale price set at all? */
export const hasSalePrice = (p: Partial<Product>): boolean =>
  Boolean(p.sale_price && p.sale_price > 0);

const endMs = (p: Partial<Product>): number | null => {
  if (!p.sale_ends_at) return null;
  const t = new Date(p.sale_ends_at).getTime();
  return Number.isFinite(t) ? t : null;
};

/** True once a dated sale has passed. Undated sales never expire. */
export const isSaleExpired = (p: Partial<Product>, now: number = Date.now()): boolean => {
  const t = endMs(p);
  return t !== null && t <= now;
};

/**
 * The only question anything in the app should ask before showing a discount.
 * A sale is live when it is switched on, has a price, and has not expired.
 */
export const isSaleActive = (p: Partial<Product>, now: number = Date.now()): boolean =>
  Boolean(p.is_on_sale) && hasSalePrice(p) && !isSaleExpired(p, now);

/** What the customer actually pays for one unit right now. */
export const effectivePrice = (p: Partial<Product>, now: number = Date.now()): number => {
  const regular = Number(p.price) || 0;
  if (!isSaleActive(p, now)) return regular;
  return Number(p.sale_price) || regular;
};

export const discountPercent = (p: Partial<Product>, now: number = Date.now()): number => {
  const regular = Number(p.price) || 0;
  if (!isSaleActive(p, now) || regular <= 0) return 0;
  return Math.max(0, Math.round((1 - Number(p.sale_price) / regular) * 100));
};

/** Milliseconds left, or null when the sale has no end time. */
export const timeLeftMs = (p: Partial<Product>, now: number = Date.now()): number | null => {
  const t = endMs(p);
  if (t === null) return null;
  return Math.max(0, t - now);
};

export const hasCountdown = (p: Partial<Product>, now: number = Date.now()): boolean =>
  isSaleActive(p, now) && timeLeftMs(p, now) !== null;

export interface TimeLeft {
  d: number;
  h: number;
  m: number;
  s: number;
  done: boolean;
}

export function splitTimeLeft(ms: number): TimeLeft {
  if (ms <= 0) return { d: 0, h: 0, m: 0, s: 0, done: true };
  const total = Math.floor(ms / 1000);
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60,
    done: false,
  };
}

/** "2d 4h", "4h 13m", "13m 22s", "22s" - drops empty leading units. */
export function formatTimeLeft(ms: number): string {
  const { d, h, m, s } = splitTimeLeft(ms);
  const parts: string[] = [];
  if (d) parts.push(`${d}d`);
  if (h || parts.length) parts.push(`${h}h`);
  if (m || parts.length) parts.push(`${m}m`);
  if (!d) parts.push(`${s}s`);
  return parts.join(' ');
}

/** ISO string for a <input type="datetime-local">, in the browser's timezone. */
export function toDateTimeLocal(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const fromDateTimeLocal = (value: string): string | null =>
  value ? new Date(value).toISOString() : null;

/** "+3 days" style helpers for the admin quick buttons. */
export function inHours(hours: number, from: number = Date.now()): string {
  return new Date(from + hours * 3600 * 1000).toISOString();
}
