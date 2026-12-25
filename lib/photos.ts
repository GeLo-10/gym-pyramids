import { Product } from '../types';
import { colorImagesFor, FIXED_SHIRT_COLORS } from './shirtStock';

export interface Shot {
  url: string;
  label: string;
  color?: string;
}

// Every photo a product has, in a fixed order, so the slideshow can walk the
// customer through all of them: the first photo of each colour, then any extra
// angles that colour has (front, back, and so on), then the plain gallery
// photos. Repeats are dropped so a colour listed as both a colour photo and a
// gallery photo is not shown twice.
//
// `preferred` only decides which colour is shown FIRST (the shop uses it to put
// the colours that are in stock up front). It must never decide which photos
// exist: every colour the product has a photo for is shown, even a sold out
// colour and even a colour the shop has hidden. Otherwise a product silently
// ends up with a single photo and nothing to move.
export function productShots(product: Product, preferred: string[] = []): Shot[] {
  const out: Shot[] = [];
  const seen = new Set<string>();

  const add = (url: string | undefined | null, label: string, color?: string) => {
    if (typeof url !== 'string') return;
    const clean = url.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    out.push({ url: clean, label, color });
  };

  const own = product.color_images && typeof product.color_images === 'object' ? product.color_images : {};
  const key = (s: string) => s.trim().toLowerCase();
  // The product's own colour names are the truth about which photos it has.
  const ownKeys = Object.keys(own);

  const order: string[] = [];
  for (const name of [...preferred, ...FIXED_SHIRT_COLORS, ...ownKeys]) {
    const k = key(name);
    // Match whatever the product actually calls this colour, e.g. "Black" vs "black".
    const actual = ownKeys.find((o) => key(o) === k);
    if (actual && !order.includes(actual)) order.push(actual);
  }

  for (const color of order) {
    const imgs = colorImagesFor(product, color);
    imgs.forEach((url, i) => {
      const angle = imgs.length > 1 ? ['Front', 'Back', 'Side', 'Detail'][i] || `View ${i + 1}` : 'Front';
      add(url, `${color} ${angle}`, color);
    });
  }

  // The main photo comes next unless it was already shown as a colour photo.
  add(product.image, 'Front');
  (product.media || []).forEach((m, i) => add(m?.url, `View ${i + 1}`));

  return out;
}

// Scrolls the chip at `index` into view inside a horizontal colour strip, but
// only when it is actually off screen, so choosing a colour never yanks the row
// sideways for no reason.
export function revealChip(row: HTMLElement | null, index: number) {
  if (!row) return;
  const chip = row.querySelector<HTMLElement>(`[data-color-index="${index}"]`);
  if (!chip) return;
  const left = chip.offsetLeft;
  const right = left + chip.offsetWidth;
  if (left < row.scrollLeft + 8) {
    row.scrollTo({ left: Math.max(0, left - 16), behavior: 'smooth' });
  } else if (right > row.scrollLeft + row.clientWidth - 8) {
    row.scrollTo({ left: right - row.clientWidth + 16, behavior: 'smooth' });
  }
}
