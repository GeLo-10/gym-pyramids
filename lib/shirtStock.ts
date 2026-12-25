import { Product, SiteSettings, SleeveType } from '../types';

export const FIXED_SHIRT_COLORS = ['red', 'black', 'white'];

export const DEFAULT_HOT_SIZES = ['S', 'M', 'L', 'XL'];
export const DEFAULT_COLD_SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

// Read the image list for a product's color (handles both string and array legacy shapes).
export function colorImagesFor(p: Product, color: string): string[] {
  const raw = p.color_images?.[color];
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return raw ? [raw] : [];
}

export function productSleeve(p: Product): SleeveType {
  const tags = (p.tags || []).map((t) => t.toLowerCase());
  return tags.includes('long-sleeve') ? 'long' : 'short';
}

export function shirtSizes(settings: SiteSettings | null | undefined, sleeve: SleeveType): string[] {
  const configured = settings?.shirt_sizes?.[sleeve];
  if (configured && Array.isArray(configured) && configured.filter(Boolean).length > 0) {
    return configured.filter(Boolean) as string[];
  }
  return sleeve === 'long' ? DEFAULT_COLD_SIZES : DEFAULT_HOT_SIZES;
}

export function colorStock(settings: SiteSettings | null | undefined, sleeve: SleeveType, color: string): number {
  const stocks = settings?.shirt_stocks?.[sleeve];
  if (!stocks) return 0;
  if (isLegacyStockShape(stocks)) {
    const v = (stocks as Record<string, number>)[color];
    return typeof v === 'number' && !isNaN(v) ? v : 0;
  }
  let total = 0;
  const asMatrix = stocks as unknown as Record<string, Record<string, number>>;
  for (const perSize of Object.values(asMatrix)) {
    const v = perSize?.[color];
    if (typeof v === 'number' && !isNaN(v)) total += v;
  }
  return total;
}

// Per-size, per-color quantity (new shape). Returns 0 for legacy data.
export function sizeColorStock(settings: SiteSettings | null | undefined, sleeve: SleeveType, size: string, color: string): number {
  const stocks = settings?.shirt_stocks?.[sleeve];
  if (!stocks || isLegacyStockShape(stocks)) return 0;
  const asMatrix = stocks as unknown as Record<string, Record<string, number>>;
  const v = asMatrix[size]?.[color];
  return typeof v === 'number' && !isNaN(v) ? v : 0;
}

export function totalShirtStock(settings: SiteSettings | null | undefined, sleeve: SleeveType): number {
  const stocks = settings?.shirt_stocks?.[sleeve];
  if (!stocks) return 0;
  const asMatrix = stocks as unknown as Record<string, Record<string, number>>;
  const colors = isLegacyStockShape(stocks)
    ? Object.keys(stocks)
    : Array.from(new Set(Object.values(asMatrix).flatMap((m) => Object.keys(m || {}))));
  return colors.reduce((acc, c) => acc + colorStock(settings, sleeve, c), 0);
}

// Products in these special categories show NO color swatches on cards/details.
export const HIDE_COLOR_CATEGORIES = ['Best Sellers', 'New Arrivals'];

// Only New Arrivals manage their OWN sizes/colors/stocks in the product editor.
// Everything else (including Best Sellers & Sales) uses the global Shirt Sizes page.
export const SPECIAL_PRODUCT_CATEGORIES = ['New Arrivals'];

export function usesPerProductConfig(p: Product): boolean {
  return SPECIAL_PRODUCT_CATEGORIES.includes(p.category);
}

export function productColorsFor(p: Product): string[] {
  if (HIDE_COLOR_CATEGORIES.includes(p.category)) return [];
  return FIXED_SHIRT_COLORS;
}

// Colors that should actually show for a product (only those with stock > 0).
export function visibleStockColors(p: Product, settings: SiteSettings | null | undefined): string[] {
  const base = productColorsFor(p);
  if (base.length === 0) return [];
  return base.filter((c) => colorStock(settings, productSleeve(p), c) > 0);
}

export function productSizesFor(p: Product, settings: SiteSettings | null | undefined): string[] {
  if (!usesPerProductConfig(p)) return shirtSizes(settings, productSleeve(p));
  const own = (p.sizes || []).map((s) => s.trim()).filter(Boolean);
  return own.length > 0 ? own : shirtSizes(settings, productSleeve(p));
}

function isLegacyStockShape(stocks: Record<string, unknown>): boolean {
  const keys = Object.keys(stocks);
  if (keys.length === 0) return true;
  return keys.every((k) => FIXED_SHIRT_COLORS.includes(k.toLowerCase()));
}

export function colorStockFor(p: Product, settings: SiteSettings | null | undefined, color: string): number {
  if (!usesPerProductConfig(p)) return colorStock(settings, productSleeve(p), color);
  const cs = p.color_stocks?.[color];
  if (typeof cs === 'number') return cs;
  const css = p.color_size_stocks?.[color];
  if (css && Object.keys(css).length > 0) {
    return Object.values(css).reduce<number>((acc, v) => acc + ((v as number) || 0), 0);
  }
  const ss = p.size_stocks;
  if (ss && Object.keys(ss).length > 0) {
    return Object.values(ss).reduce<number>((acc, v) => acc + ((v as number) || 0), 0);
  }
  return 999;
}

export function totalProductStock(p: Product, settings: SiteSettings | null | undefined): number {
  if (!usesPerProductConfig(p)) return totalShirtStock(settings, productSleeve(p));
  const cs = p.color_stocks;
  if (cs && Object.keys(cs).length > 0) return Object.values(cs).reduce((acc, v) => acc + (v || 0), 0);
  const css = p.color_size_stocks;
  if (css && Object.keys(css).length > 0) {
    return Object.values(css).reduce((acc, m) => acc + Object.values(m || {}).reduce((x, y) => x + (y || 0), 0), 0);
  }
  const ss = p.size_stocks;
  if (ss && Object.keys(ss).length > 0) return Object.values(ss).reduce((acc, v) => acc + (v || 0), 0);
  return p.stock_quantity ?? 999;
}

export function isShirtLike(p: Product): boolean {
  return !!(p.colors && p.colors.length > 0) || (p.tags || []).some((t: string) => ['short-sleeve', 'long-sleeve'].includes(t.toLowerCase()));
}

// Sold-out state for the storefront. Regular shirts follow the global Shirt
// Sizes stock; Best Sellers / New Arrivals use their own per-product flag/stock.
export function isProductSoldOut(p: Product, settings: SiteSettings | null | undefined): boolean {
  if (p.category === 'Best Sellers' || p.category === 'New Arrivals') {
    return !!p.is_out_of_stock || totalProductStock(p, settings) === 0;
  }
  return totalProductStock(p, settings) === 0;
}

function clampStock(v: number): number {
  return Math.max(0, Math.floor(v) || 0);
}

// Immutably decrement the global shirt stock after a purchase.
// Returns a new SiteSettings object (or the same reference if nothing changed).
// size/color may be undefined (quick-add from cards) — then we drain the
// largest available cell so the total still drops by qty.
export function decrementShirtStock(
  settings: SiteSettings | null | undefined,
  sleeve: SleeveType,
  size: string | undefined,
  color: string | undefined,
  qty: number
): SiteSettings | null | undefined {
  if (!settings || qty <= 0) return settings;
  const stocks = settings.shirt_stocks?.[sleeve];
  if (!stocks || Object.keys(stocks).length === 0) return settings;

  const next: SiteSettings = {
    ...settings,
    shirt_stocks: { ...(settings.shirt_stocks || {}) },
  };
  const nextSleeve = (next.shirt_stocks![sleeve] = JSON.parse(JSON.stringify(stocks)) as Record<string, Record<string, number> | number>);

  let remaining = qty;
  const legacy = isLegacyStockShape(nextSleeve);

  if (legacy) {
    const flat = nextSleeve as Record<string, number>;
    if (color && typeof flat[color] === 'number') {
      flat[color] = clampStock(flat[color] - remaining);
    } else if (size) {
      // legacy has no sizes — just drain the requested color or the largest color
      const keys = Object.keys(flat).filter((k) => typeof flat[k] === 'number' && flat[k] > 0).sort((a, b) => flat[b] - flat[a]);
      for (const k of keys) {
        if (remaining <= 0) break;
        const take = Math.min(flat[k], remaining);
        flat[k] = clampStock(flat[k] - take);
        remaining -= take;
      }
    } else {
      const keys = Object.keys(flat).filter((k) => typeof flat[k] === 'number' && flat[k] > 0).sort((a, b) => flat[b] - flat[a]);
      for (const k of keys) {
        if (remaining <= 0) break;
        const take = Math.min(flat[k], remaining);
        flat[k] = clampStock(flat[k] - take);
        remaining -= take;
      }
    }
  } else {
    const matrix = nextSleeve as Record<string, Record<string, number>>;
    // Build a priority list of cells to drain (largest stock first).
    const candidates: { size: string; color: string; qty: number }[] = [];
    for (const [sz, row] of Object.entries(matrix)) {
      if (!row) continue;
      for (const [c, v] of Object.entries(row)) {
        if (typeof v === 'number' && v > 0) candidates.push({ size: sz, color: c, qty: v });
      }
    }
    // If the customer picked a specific size+color, drain exactly that cell first.
    if (size && color && matrix[size] && typeof matrix[size][color] === 'number' && matrix[size][color] > 0) {
      const exact = { size, color, qty: matrix[size][color] };
      const take = Math.min(exact.qty, remaining);
      matrix[size][color] = clampStock(matrix[size][color] - take);
      remaining -= take;
    } else if (size && !color && matrix[size]) {
      const cells = Object.entries(matrix[size])
        .filter(([, v]) => typeof v === 'number' && v > 0)
        .sort((a, b) => (b[1] as number) - (a[1] as number));
      for (const [c, v] of cells) {
        if (remaining <= 0) break;
        const take = Math.min(v as number, remaining);
        matrix[size][c] = clampStock((matrix[size][c] || 0) - take);
        remaining -= take;
      }
    } else if (!size && color) {
      const cells = candidates.filter((c) => c.color === color).sort((a, b) => b.qty - a.qty);
      for (const cell of cells) {
        if (remaining <= 0) break;
        const take = Math.min(cell.qty, remaining);
        matrix[cell.size][cell.color] = clampStock(matrix[cell.size][cell.color] - take);
        remaining -= take;
      }
    } else {
      candidates.sort((a, b) => b.qty - a.qty);
      for (const cell of candidates) {
        if (remaining <= 0) break;
        const take = Math.min(cell.qty, remaining);
        matrix[cell.size][cell.color] = clampStock(matrix[cell.size][cell.color] - take);
        remaining -= take;
      }
    }
  }

  return next;
}

// Immutably decrement a per-product (Best Sellers / New Arrivals) stock.
export function decrementProductStock(p: Product, size: string | undefined, color: string | undefined, qty: number): Product {
  if (qty <= 0) return p;
  const css = p.color_size_stocks;
  if (css && Object.keys(css).length > 0) {
    const next: Record<string, Record<string, number>> = {};
    for (const [c, m] of Object.entries(css)) {
      next[c] = { ...(m || {}) };
    }
    if (color && size && next[color] && typeof next[color][size] === 'number') {
      next[color][size] = clampStock(next[color][size] - qty);
    } else if (color && next[color]) {
      // drain across all sizes of that color
      let remaining = qty;
      const keys = Object.entries(next[color]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      for (const [sz, v] of keys) {
        if (remaining <= 0) break;
        const take = Math.min(v, remaining);
        next[color][sz] = clampStock(v - take);
        remaining -= take;
      }
    } else {
      // drain largest cells across the whole matrix
      let remaining = qty;
      const cells: [string, string, number][] = [];
      for (const [c, m] of Object.entries(next)) {
        for (const [sz, v] of Object.entries(m)) {
          if (v > 0) cells.push([c, sz, v]);
        }
      }
      cells.sort((a, b) => b[2] - a[2]);
      for (const [c, sz, v] of cells) {
        if (remaining <= 0) break;
        const take = Math.min(v, remaining);
        next[c][sz] = clampStock(next[c][sz] - take);
        remaining -= take;
      }
    }
    return { ...p, color_size_stocks: next };
  }
  const cs = p.color_stocks;
  if (cs && Object.keys(cs).length > 0) {
    const next = { ...cs };
    if (color && typeof next[color] === 'number') {
      next[color] = clampStock(next[color] - qty);
    } else {
      let remaining = qty;
      const keys = Object.entries(next).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      for (const [c, v] of keys) {
        if (remaining <= 0) break;
        const take = Math.min(v, remaining);
        next[c] = clampStock(v - take);
        remaining -= take;
      }
    }
    return { ...p, color_stocks: next };
  }
  const ss = p.size_stocks;
  if (ss && Object.keys(ss).length > 0) {
    const next = { ...ss };
    if (size && typeof next[size] === 'number') {
      next[size] = clampStock(next[size] - qty);
    } else {
      let remaining = qty;
      const keys = Object.entries(next).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
      for (const [sz, v] of keys) {
        if (remaining <= 0) break;
        const take = Math.min(v, remaining);
        next[sz] = clampStock(v - take);
        remaining -= take;
      }
    }
    return { ...p, size_stocks: next };
  }
  const variants = p.variants;
  if (variants && variants.length > 0) {
    return {
      ...p,
      variants: variants.map((v) => ({ ...v, stock_quantity: clampStock((v.stock_quantity || 0) - qty) })),
    };
  }
  return { ...p, stock_quantity: clampStock((p.stock_quantity || 0) - qty) };
}

// Immutably add stock back (used when a customer cancels/deletes an order
// inside the 24h edit window). Mirrors decrementProductStock.
export function incrementProductStock(p: Product, size: string | undefined, color: string | undefined, qty: number): Product {
  if (qty <= 0) return p;
  const css = p.color_size_stocks;
  if (css && Object.keys(css).length > 0) {
    const next: Record<string, Record<string, number>> = {};
    for (const [c, m] of Object.entries(css)) {
      next[c] = { ...(m || {}) };
    }
    if (color && size && next[color] && typeof next[color][size] === 'number') {
      next[color][size] = Math.max(0, next[color][size] + qty);
    } else if (color && next[color]) {
      const [firstSize] = Object.keys(next[color]);
      if (firstSize) next[color][firstSize] = Math.max(0, next[color][firstSize] + qty);
    } else {
      const firstColor = Object.keys(next)[0];
      const firstSize = firstColor ? Object.keys(next[firstColor])[0] : undefined;
      if (firstColor && firstSize) next[firstColor][firstSize] = Math.max(0, next[firstColor][firstSize] + qty);
    }
    return { ...p, color_size_stocks: next };
  }
  const cs = p.color_stocks;
  if (cs && Object.keys(cs).length > 0) {
    const next = { ...cs };
    const key = color && typeof next[color] === 'number' ? color : Object.keys(next)[0];
    if (key) next[key] = Math.max(0, (next[key] || 0) + qty);
    return { ...p, color_stocks: next };
  }
  const ss = p.size_stocks;
  if (ss && Object.keys(ss).length > 0) {
    const next = { ...ss };
    const key = size && typeof next[size] === 'number' ? size : Object.keys(next)[0];
    if (key) next[key] = Math.max(0, (next[key] || 0) + qty);
    return { ...p, size_stocks: next };
  }
  const variants = p.variants;
  if (variants && variants.length > 0) {
    const target = variants[0];
    return {
      ...p,
      variants: variants.map((v, i) => (i === 0 ? { ...v, stock_quantity: Math.max(0, (v.stock_quantity || 0) + qty) } : v)),
    };
  }
  return { ...p, stock_quantity: Math.max(0, (p.stock_quantity || 0) + qty) };
}

// Add stock back to the global Shirt Sizes matrix (mirror of decrementShirtStock).
export function incrementShirtStock(
  settings: SiteSettings | null | undefined,
  sleeve: SleeveType,
  size: string | undefined,
  color: string | undefined,
  qty: number
): SiteSettings | null | undefined {
  if (!settings || qty <= 0) return settings;
  const stocks = settings.shirt_stocks?.[sleeve];
  if (!stocks || Object.keys(stocks).length === 0) return settings;

  const next: SiteSettings = {
    ...settings,
    shirt_stocks: { ...(settings.shirt_stocks || {}) },
  };
  const nextSleeve = (next.shirt_stocks![sleeve] = JSON.parse(JSON.stringify(stocks)) as Record<string, Record<string, number> | number>);
  const legacy = isLegacyStockShape(nextSleeve);

  if (legacy) {
    const flat = nextSleeve as Record<string, number>;
    const key = color && typeof flat[color] === 'number'
      ? color
      : size && typeof flat[size] === 'number'
        ? size
        : Object.keys(flat).find((k) => typeof flat[k] === 'number');
    if (key) flat[key] = Math.max(0, (flat[key] || 0) + qty);
    return next;
  }

  const matrix = nextSleeve as Record<string, Record<string, number>>;
  let remaining = qty;

  if (size && color && matrix[size] && typeof matrix[size][color] === 'number') {
    matrix[size][color] = Math.max(0, matrix[size][color] + remaining);
    remaining = 0;
  }

  while (remaining > 0) {
    const cells: [string, string, number][] = [];
    for (const [sz, row] of Object.entries(matrix)) {
      for (const [c, v] of Object.entries(row || {})) {
        if (typeof v === 'number') cells.push([sz, c, v]);
      }
    }
    if (cells.length === 0) break;
    const [sz, c, v] = cells.sort((a, b) => b[2] - a[2])[0];
    const take = Math.min(v, remaining);
    matrix[sz][c] = Math.max(0, matrix[sz][c] + take);
    remaining -= take;
    if (take === 0) break;
  }

  return next;
}