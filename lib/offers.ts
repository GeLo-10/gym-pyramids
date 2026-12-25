import { CartItem, Offer } from '../types';
import { effectivePrice, isSaleActive, timeLeftMs } from './sale';

export type OfferKind = 'bogo' | 'percent' | 'fixed';

/** Which sleeve length an offer covers. Anything unset means both. */
export type OfferSleeve = 'any' | 'short' | 'long';

/**
 * The category value that means "every category". This is a sentinel stored in
 * offers.category rather than a real category name, so an admin can run an
 * offer across the whole shop without having to add it to every category.
 * Comparing against this can never collide with real data, because no category
 * is called "all".
 */
export const ALL_CATEGORIES = 'all';

export interface AppliedOffer {
  offer: Offer;
  savings: number;
  /**
   * cart line key -> how many units of that exact line are free under a
   * buy-N-get-M offer.
   *
   * Keyed by the whole line, not just the product, because the cart holds one
   * line per product per size per colour. Two sizes of the same shirt are two
   * lines that share a product id, so keying on the product alone would tell
   * the customer each of those lines has a free shirt in it.
   */
  freeUnits: Record<string, number>;
  label: string;
}

/** The one key that identifies a single checkout line. */
export const cartLineKey = (item: {
  id: string;
  selected_size?: string | null;
  selected_color?: string | null;
}): string => `${item.id}|${item.selected_size || ''}|${item.selected_color || ''}`;

/** An offer only counts when it is active, inside its dates, under its limit. */
export function isOfferLive(o: Offer, now: number = Date.now()): boolean {
  if (!o || o.is_active === false) return false;
  if (o.starts_at && new Date(o.starts_at).getTime() > now) return false;
  if (o.ends_at && new Date(o.ends_at).getTime() <= now) return false;
  if (o.usage_limit != null && o.used_count >= o.usage_limit) return false;
  const kind = (o.kind || 'bogo') as OfferKind;
  if (kind === 'bogo' && (!(Number(o.buy_qty) > 0) || !(Number(o.get_qty) > 0))) return false;
  if (kind === 'percent' && !(Number(o.discount_percent) > 0)) return false;
  if (kind === 'fixed' && !(Number(o.discount_amount) > 0)) return false;
  return true;
}

/**
 * The sleeve a product actually is. Read from the tag, which is what the size
 * picker uses, so an offer can never disagree with the sizes the customer was
 * shown. A product with no sleeve tag counts as short, matching productSleeve.
 */
export function offerSleeve(p: { tags?: string[] | null }): 'short' | 'long' {
  return (p?.tags || []).some(t => String(t).toLowerCase().includes('long')) ? 'long' : 'short';
}

/** What the sleeve filter means, in the admin's words. */
export const SLEEVE_LABEL: Record<OfferSleeve, string> = {
  any: 'Short + Long sleeves',
  short: 'Short sleeves only',
  long: 'Long sleeves only',
};

/**
 * The pieces an offer may count. It has to match on BOTH the category and the
 * sleeve, so a "long sleeves only" offer can never be redeemed against a
 * short-sleeve piece of the same category, and the pieces outside the scope
 * are not even grouped into the buy-N-get-M count.
 */
const eligible = (cart: CartItem[], offer: Offer): CartItem[] => {
  const scope = (offer.sleeve || 'any') as OfferSleeve;
  const allCats = offer.category === ALL_CATEGORIES;
  return cart.filter(i => {
    if (!allCats && i.category !== offer.category) return false;
    if (scope === 'any') return true;
    return offerSleeve(i) === scope;
  });
};

/** What the category filter covers, in the admin's words. */
export const CATEGORY_LABEL = (category: string): string =>
  category === ALL_CATEGORIES ? 'All categories' : category;

function describe(o: Offer): string {
  const scope = (o.sleeve || 'any') as OfferSleeve;
  const cat = CATEGORY_LABEL(o.category);
  const where = scope === 'any' ? cat : `${cat} - ${SLEEVE_LABEL[scope].replace(' only', '')}`;
  if (o.kind === 'bogo') return `Buy ${o.buy_qty} Get ${o.get_qty} Free - ${where}`;
  if (o.kind === 'percent') return `${o.discount_percent}% off ${where}`;
  return `EGP ${o.discount_amount} off ${where}`;
}

/**
 * How much this one offer takes off the cart.
 *
 * Prices are always read through effectivePrice(), so a unit that is already
 * on a timed sale starts from the discounted number. That is what keeps the
 * "best of the two, never both" rule true: the offer can only ever improve
 * on the sale price, never undo it.
 */
export function evaluateOffer(offer: Offer, cart: CartItem[], now: number = Date.now()) {
  const lines = eligible(cart, offer);
  if (!lines.length) return null;

  const freeUnits: Record<string, number> = {};

  if (offer.kind === 'percent') {
    const pct = (Number(offer.discount_percent) || 0) / 100;
    if (pct <= 0) return null;
    let savings = 0;
    for (const line of lines) {
      const unit = effectivePrice(line, now);
      // Never worse than the sale price the customer already qualifies for.
      const after = Math.min(unit, (Number(line.price) || 0) * (1 - pct));
      savings += Math.max(0, unit - Math.max(0, after)) * line.quantity;
    }
    return savings > 0 ? { savings: round2(savings), freeUnits } : null;
  }

  if (offer.kind === 'fixed') {
    const amount = Number(offer.discount_amount) || 0;
    if (amount <= 0) return null;
    const qualifying = lines.reduce((a, l) => a + effectivePrice(l, now) * l.quantity, 0);
    const savings = Math.min(amount, qualifying);
    return savings > 0 ? { savings: round2(savings), freeUnits } : null;
  }

  // Buy N get M free, scoped to the offer's category.
  const buy = Math.max(1, Math.floor(Number(offer.buy_qty) || 2));
  const get = Math.max(1, Math.floor(Number(offer.get_qty) || 1));
  const totalQty = lines.reduce((a, l) => a + l.quantity, 0);
  // A group is buy + get pieces: "buy 2 get 1" needs 3 in the basket before
  // anything is free, and every full group earns one more free piece.
  const freeQty = Math.floor(totalQty / (buy + get)) * get;
  if (freeQty <= 0) return null;

  // Every single unit is listed on its own, so each free unit can be pinned to
  // the one line it belongs to. Cheapest qualifying units are the free ones, so
  // the saving is the smallest sensible one and no customer can game it.
  const units: { key: string; unit: number }[] = [];
  for (const line of lines) {
    const key = cartLineKey(line);
    for (let n = 0; n < line.quantity; n++) {
      units.push({ key, unit: effectivePrice(line, now) });
    }
  }
  units.sort((a, b) => a.unit - b.unit);

  let savings = 0;
  for (let n = 0; n < freeQty; n++) {
    const unit = units[n];
    if (!unit) break;
    freeUnits[unit.key] = (freeUnits[unit.key] || 0) + 1;
    savings += unit.unit;
  }

  return savings > 0 ? { savings: round2(savings), freeUnits } : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The single most valuable live offer for this cart, or null. */
export function bestOfferFor(
  offers: Offer[] | null | undefined,
  cart: CartItem[],
  now: number = Date.now(),
): AppliedOffer | null {
  if (!offers?.length || !cart.length) return null;
  let best: AppliedOffer | null = null;
  for (const offer of offers) {
    if (!isOfferLive(offer, now)) continue;
    const result = evaluateOffer(offer, cart, now);
    if (!result) continue;
    if (!best || result.savings > best.savings) {
      best = { offer, savings: result.savings, freeUnits: result.freeUnits, label: describe(offer) };
    }
  }
  return best;
}

/** Live offers worth advertising on the storefront, soonest deadline first. */
export function liveOffers(offers: Offer[] | null | undefined, now: number = Date.now()): Offer[] {
  return (offers || [])
    .filter(o => isOfferLive(o, now))
    .sort((a, b) => {
      const at = a.ends_at ? new Date(a.ends_at).getTime() : Infinity;
      const bt = b.ends_at ? new Date(b.ends_at).getTime() : Infinity;
      return at - bt;
    });
}

export function offerCountdownMs(offer: Offer, now: number = Date.now()): number | null {
  if (!offer?.ends_at) return null;
  const t = new Date(offer.ends_at).getTime();
  if (!Number.isFinite(t)) return null;
  return Math.max(0, t - now);
}

export { isSaleActive, timeLeftMs };
