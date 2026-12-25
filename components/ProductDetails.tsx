import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Product, SiteSettings, SizeRecRow, ShirtDesign, ShirtColor, DEFAULT_SIZE_RECOMMENDATION_SIZES } from '../types';
import { ArrowLeft, ChevronLeft, ChevronRight, ShoppingCart, Check, Shield, Zap, Truck, Ruler, X, Sparkles, Palette } from 'lucide-react';
import { visibleStockColors, productSleeve, productSizesFor, isShirtLike, colorStockFor, totalProductStock, colorImagesFor } from '../lib/shirtStock';
import { isSaleActive, effectivePrice } from '../lib/sale';
import { usePhotoCycle, usePreloadImages } from '../lib/usePhotoCycle';
import { productShots, revealChip, Shot } from '../lib/photos';
import SaleCountdownBar from './SaleCountdownBar';

const COLOR_HEX: Record<string, string> = {
  red: '#e11d48', black: '#111111', white: '#ffffff', blue: '#3b82f6', green: '#22c55e',
  yellow: '#eab308', orange: '#f97316', purple: '#a855f7', pink: '#ec4899', brown: '#8b5a2b',
  grey: '#6b7280', gray: '#6b7280', gold: '#d4af37', silver: '#c0c0c0', navy: '#1e3a8a',
  teal: '#14b8a6', cyan: '#06b6d4', maroon: '#800000', beige: '#f5f5dc', cream: '#fffdd0'
};
function resolveColor(color: string): string {
  const lower = color.trim().toLowerCase();
  if (COLOR_HEX[lower]) return COLOR_HEX[lower];
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(lower)) return lower;
  return color.trim();
}

interface ProductDetailsProps {
  product: Product;
  allProducts: Product[];
  settings: SiteSettings;
  initialColor?: string;
  onAddToCart: (p: Product, size?: string, design?: ShirtDesign, color?: string) => void;
  onProductClick: (p: Product) => void;
  onBack: () => void;
  allowDesign?: boolean;
}

const ProductDetails: React.FC<ProductDetailsProps> = ({ product, allProducts, settings, initialColor = '', onAddToCart, onProductClick, onBack, allowDesign = true }) => {
  const [isAdded, setIsAdded] = useState(false);
  // Ticks so a timed sale that reaches zero reverts this page to the normal
  // price without the customer reloading anything.
  const [now, setNow] = useState(() => Date.now());
  const onSaleNow = isSaleActive(product, now);
  const soldFor = effectivePrice(product, now);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [sizeSheet, setSizeSheet] = useState<'guide' | 'rec' | null>(null);
  const [recHeight, setRecHeight] = useState('');
  const [recWeight, setRecWeight] = useState('');
  const [recFit, setRecFit] = useState<'regular' | 'compressed'>('regular');
  const [recResult, setRecResult] = useState('');
  const [selectedDesign, setSelectedDesign] = useState<ShirtDesign | null>(null);
  const [isDesignPickerOpen, setIsDesignPickerOpen] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string>(initialColor);

  // Reset the chosen design when the product changes
  const productId = product.id;
  useEffect(() => {
    setSelectedDesign(null);
    setSelectedColor(initialColor);
  }, [productId, product.image, initialColor]);

  // Only poll while there is a deadline to watch. Once it passes, the last
  // tick flips the price back and the interval stops.
  useEffect(() => {
    if (!product.sale_ends_at) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (new Date(product.sale_ends_at!).getTime() <= t) {
        window.clearInterval(id);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [product.sale_ends_at]);

  const shirtColor = (product.tags || []).find(t => ['red', 'black', 'white'].includes(t.toLowerCase()))?.toLowerCase() as ShirtColor | undefined;

  const allEnabledDesigns = (settings.designs || []).filter(d => d.is_enabled);
  const shortDesigns = allEnabledDesigns.filter(d => (d.sleeve || 'short') !== 'long');
  const longDesigns = allEnabledDesigns.filter(d => (d.sleeve || 'long') === 'long');
  const isShirtItem = isShirtLike(product);
  const sleeve = productSleeve(product);
  const displaySizes = isShirtItem ? productSizesFor(product, settings) : (product.sizes || []);
  const detailColors = isShirtItem ? visibleStockColors(product, settings) : (product.colors || []);

  // Every photo of this product in one list: the first shot of each colour, any
  // extra angles, then the gallery. The big picture walks through them by
  // itself, and the arrows outside the photo step through every one of them,
  // so all the colours get seen whatever the customer does.
  const shots = useMemo<Shot[]>(() => {
    if (selectedDesign) {
      const design: Shot[] = [{ url: selectedDesign.image_url, label: 'Front' }];
      if (selectedDesign.back_image_url) design.push({ url: selectedDesign.back_image_url, label: 'Back' });
      (product.media || []).forEach((m, i) => design.push({ url: m?.url, label: `View ${design.length + i}` }));
      return design.filter(s => !!s.url);
    }
    return productShots(product, detailColors);
  }, [product, detailColors, selectedDesign]);

  // On the product page the customer has already picked this product and is
  // looking at it, so the photo holds still. The arrows, the thumbnails and the
  // colour chips are the only things that change it here.
  const photoCycle = usePhotoCycle(shots.length, { auto: false });
  usePreloadImages(useMemo(() => shots.map(s => s.url), [shots]));
  const photoIndex = photoCycle.index;
  const shot = shots[photoIndex] || shots[0];
  const colorRowRef = useRef<HTMLDivElement | null>(null);

  // The photo on show drives the colour row, so the two never disagree.
  useEffect(() => {
    if (shot?.color) setSelectedColor(shot.color);
  }, [shot?.url]);

  useEffect(() => {
    if (selectedColor) {
      const at = detailColors.indexOf(selectedColor);
      if (at >= 0) revealChip(colorRowRef.current, at);
    }
  }, [selectedColor, detailColors.length]);

  // Choosing a colour is a request to see that colour, so the slideshow jumps
  // to its first photo.
  const pickColor = (color: string) => {
    const at = shots.findIndex(s => s.color === color);
    if (at >= 0) photoCycle.goTo(at);
    setSelectedColor(color);
  };

  // A new product, a new design, or arriving from a card that had a colour
  // chosen, all start the slideshow at the right photo rather than wherever the
  // counter happened to be.
  useEffect(() => {
    const wanted = initialColor ? shots.findIndex(s => s.color === initialColor) : -1;
    photoCycle.goTo(wanted >= 0 ? wanted : 0);
  }, [productId, initialColor, selectedDesign?.id]);

  const showDesignArea = allowDesign && !!product.allows_design && isShirtItem && allEnabledDesigns.length > 0;

  let relatedProducts = allProducts
    .filter(p => p.id !== product.id && p.category === product.category && p.is_enabled)
    .slice(0, 3);
    
  if (relatedProducts.length === 0) {
    // Fallback: Show random enabled products if no products from the same category
    relatedProducts = allProducts
        .filter(p => p.id !== product.id && p.is_enabled)
        .slice(0, 3);
  }

  const handleAdd = () => {
    if (displaySizes.length > 0 && !selectedSize) {
      alert('Please select a size before adding to cart.');
      return;
    }
    if (showDesignArea && !selectedDesign) {
      alert('Please choose a design for this shirt.');
      return;
    }
    onAddToCart(product, displaySizes.length > 0 ? selectedSize : undefined, selectedDesign || undefined, selectedColor || undefined);
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 2000);
  };

  return (
    <div className="min-h-screen pt-20 sm:pt-24 pb-12 px-4 sm:px-6 flex flex-col justify-start animate-in fade-in zoom-in-95 duration-300">
      <div className="max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24 items-center mt-8">

        {/* Left: Gallery */}
        <div className="flex flex-col gap-6" {...photoCycle.bind}>
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-zinc-700 to-zinc-900 rounded-2xl blur opacity-20 group-hover:opacity-40 transition duration-1000"></div>
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-2xl">
              <img
                key={shot?.url}
                src={shot?.url || product.image}
                alt={product.name}
                className={`w-full h-full object-cover animate-in fade-in ${photoCycle.calm ? 'duration-0' : 'duration-300'}`}
              />
              {shot?.label && (
                <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-black/85 border border-amber-500/40 text-[10px] font-black uppercase tracking-widest text-amber-400 shadow-lg bg-clip-padding">
                  {shot.label}
                </div>
              )}
              {photoCycle.enabled && (
                <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/85 border border-zinc-700 text-[10px] font-black uppercase tracking-widest text-zinc-400">
                  {photoIndex + 1} / {shots.length}
                </div>
              )}
            </div>

            {/* Arrows sit outside the photo, so every photo of the product can
                be reached without the customer's hand covering the picture. */}
            {photoCycle.enabled && (
              <>
                <button
                  onClick={() => photoCycle.step(-1)}
                  aria-label="Previous photo"
                  className="absolute -left-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white/90 hover:bg-white/25 hover:border-amber-400/60 hover:text-amber-400 transition-all flex items-center justify-center"
                >
                  <ChevronLeft size={22} />
                </button>
                <button
                  onClick={() => photoCycle.step(1)}
                  aria-label="Next photo"
                  className="absolute -right-5 top-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white/90 hover:bg-white/25 hover:border-amber-400/60 hover:text-amber-400 transition-all flex items-center justify-center"
                >
                  <ChevronRight size={22} />
                </button>
              </>
            )}
          </div>

          {/* Thumbnails */}
          {shots.length > 1 && (
            <div className="flex gap-4 overflow-x-auto pb-2 custom-scrollbar">
              {shots.map((img, i) => (
                <button
                  key={`${img.url}-${i}`}
                  onClick={() => photoCycle.goTo(i)}
                  className={`
                    flex-shrink-0 relative w-20 h-20 rounded-xl overflow-hidden border-2 transition-all
                    ${photoIndex === i
                      ? 'border-amber-500 scale-95 shadow-lg shadow-amber-500/20'
                      : 'border-zinc-800 hover:border-zinc-600'
                    }
                  `}
                >
                  <img src={img.url} className="w-full h-full object-cover" alt={img.label || "Thumbnail"} />
                  {img.label && (
                    <span className="absolute bottom-0 inset-x-0 py-0.5 text-[7px] font-black uppercase tracking-widest bg-black/80 text-amber-400 text-center">{img.label}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Info */}
        <div className="flex flex-col space-y-8 text-left">
          <div>
            <button
              onClick={onBack}
              className="group flex items-center gap-2 text-zinc-500 hover:text-white transition-colors mb-6 text-sm uppercase tracking-widest"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              BACK TO ARMORY
            </button>

            <h2 className="text-zinc-500 uppercase tracking-[0.2em] text-sm mb-2 font-display">{product.category}</h2>
            <h1 className="text-3xl md:text-6xl font-black text-white font-display leading-tight mb-4">
              {product.name}
            </h1>
            <div className="border-b border-zinc-800 pb-8 inline-block">
              {onSaleNow ? (
                <>
                  <div className="flex items-baseline gap-4">
                    <span className="text-4xl font-mono text-amber-500 font-black">
                      EGP {soldFor.toFixed(2)}
                    </span>
                    {soldFor < product.price && (
                      <span className="text-xl font-mono text-zinc-500 line-through opacity-50">
                        EGP {product.price ? product.price.toFixed(2) : '0.00'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-3 border-l-4 border-red-600 pl-3">
                    <span className="text-[10px] font-black uppercase tracking-widest text-red-500">
                      On Sale
                    </span>
                  </div>
                  <SaleCountdownBar product={product} />
                </>
              ) : (
                <p className="text-3xl font-mono text-white">
                  EGP {product.price ? product.price.toFixed(2) : '0.00'}
                </p>
              )}
              {product.low_stock_threshold && product.low_stock_threshold > 0 && (
                <div className="mt-4 flex items-center gap-2 bg-red-600/10 border border-red-600/40 rounded-lg px-4 py-3">
                  <Zap size={16} className="text-red-500 fill-red-500 shrink-0" />
                  <p className="text-xs font-black uppercase tracking-widest text-red-500">
                    Hurry! Only {product.low_stock_threshold} left in stock
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Sizing Block replacing Description */}
          {(displaySizes.length > 0) && (
            <div className="space-y-4 pt-4 border-t border-zinc-800">
              <div className="flex items-center justify-between gap-4 border-b border-zinc-900 pb-4 mb-4">
                <span className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">Select Size</span>
                <div className="flex items-center gap-4">
                  {settings.size_recommendation?.enabled !== false && (
                    <button
                      onClick={() => { setRecHeight(''); setRecWeight(''); setRecResult(''); setRecFit('regular'); setSizeSheet('rec'); }}
                      className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-500/80 hover:text-amber-400 transition-colors"
                    >
                      <Sparkles size={14} /> Size Recommendation
                    </button>
                  )}
                  <button
                    onClick={() => setSizeSheet('guide')}
                    className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-500 hover:text-amber-400 transition-colors"
                  >
                    <Ruler size={14} /> Size Guide
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {displaySizes.map((size) => {
                  const isSelected = selectedSize === size;
                  return (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`h-16 flex items-center justify-center text-sm font-black uppercase transition-all duration-300 border-[3px] ${isSelected
                        ? 'bg-white border-white text-black shadow-[0_0_30px_rgba(255,255,255,0.2)] scale-[1.02]'
                        : 'bg-transparent border-white text-white hover:bg-white hover:text-black hover:-translate-y-1 hover:shadow-[0_0_20px_rgba(255,255,255,0.1)] cursor-pointer'
                        }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>

              {/* Choose Color: jump the photo above to that colour */}
              {detailColors.length > 0 && (
                <div className="pt-6">
                  <div className="flex items-center justify-between mb-3 border-b border-zinc-900 pb-3">
                    <span className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">Select Color</span>
                    <span className="text-[9px] font-black uppercase tracking-widest text-amber-500/80">
                      {selectedColor || 'Pick a shade'}
                    </span>
                  </div>
                  {/* The colours stay a one line strip, but the photos above do
                      the moving, so these are here to jump straight to a colour
                      rather than to run a second slideshow. */}
                  <div className="relative">
                    <div
                      ref={colorRowRef}
                      className="flex flex-nowrap gap-2.5 overflow-x-auto scroll-smooth pb-1"
                      style={{ scrollbarWidth: 'none' }}
                    >
                    {detailColors.map((color, colorIndex) => {
                      const isActive = color === selectedColor;
                      const qty = isShirtItem ? colorStockFor(product, settings, color) : 999;
                      const soldOut = qty <= 0;
                      return (
                        <button
                          key={color}
                          data-color-index={colorIndex}
                          onClick={() => {
                            if (soldOut) return;
                            photoCycle.hold();
                            pickColor(color);
                            revealChip(colorRowRef.current, colorIndex);
                          }}
                          disabled={soldOut}
                          className={`flex shrink-0 items-center gap-2 pl-2 pr-3 py-1.5 rounded-full border transition-all duration-300 ${isActive
                            ? 'border-amber-500 bg-amber-500/10 scale-105 shadow-[0_0_15px_rgba(245,158,11,0.25)]'
                            : soldOut
                              ? 'border-zinc-800 opacity-40 grayscale cursor-not-allowed'
                              : 'border-zinc-800 hover:border-zinc-600'
                            }`}
                          title={soldOut ? `${color} — sold out` : `${color} — ${qty} in stock`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/20 ring-1 ring-black/40"
                            style={{ backgroundColor: resolveColor(color), boxShadow: `0 0 8px ${resolveColor(color)}66` }}
                          />
                          <span className={`text-[10px] font-black uppercase tracking-widest ${isActive ? 'text-amber-400' : 'text-zinc-500'}`}>
                            {color}
                            {isShirtItem && !soldOut && <span className="ml-1.5 text-zinc-600">({qty})</span>}
                          </span>
                        </button>
                      );
                    })}
                    </div>
                  </div>
                </div>
              )}

              {/* Selected size note: product-specific note OR universal weight range (shown on every shirt) */}
              {selectedSize && (() => {
                const productNote = product.size_notes?.[selectedSize];
                const universalRow = (settings.size_recommendation?.sizes || []).find(r => r.size === selectedSize);
                const line = productNote || (universalRow ? `Fits ${universalRow.weight_min} - ${universalRow.weight_max} kg` : '');
                if (!line) return null;
                return (
                  <div className="mt-4 flex items-center gap-3 px-4 py-3 bg-amber-500/10 border border-amber-500/30 rounded-xl animate-in fade-in slide-in-from-top duration-300">
                    <Ruler className="w-4 h-4 text-amber-500 flex-shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400">{line}</span>
                  </div>
                );
              })()}
            </div>
          )}

          <div className="grid grid-cols-3 gap-4 border-y border-zinc-800 py-6">
            <div className="flex flex-col items-center text-center gap-2">
              <Shield className="w-6 h-6 text-zinc-600" />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500">Premium Quality</span>
            </div>
            <div className="flex flex-col items-center text-center gap-2 border-l border-zinc-900">
              <Zap className="w-6 h-6 text-zinc-600" />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500">Peak Performance</span>
            </div>
            <div className="flex flex-col items-center text-center gap-2 border-l border-zinc-900">
              <Truck className="w-6 h-6 text-zinc-600" />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500">Express Delivery</span>
            </div>
          </div>

          {/* Pick your print (design) — using the store's design library */}
          {showDesignArea && (
            <div className="pt-2">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-black uppercase tracking-[0.2em] text-zinc-500">Pick Your Print</span>
                {selectedDesign && (
                  <button
                    onClick={() => setIsDesignPickerOpen(true)}
                    className="text-[10px] font-black uppercase tracking-widest text-amber-500/80 hover:text-amber-400 transition-colors"
                  >
                    Change print
                  </button>
                )}
              </div>

              {selectedDesign ? (
                <button
                  onClick={() => setIsDesignPickerOpen(true)}
                  className="w-full flex items-center gap-4 p-3 bg-zinc-900/60 border border-amber-500/30 rounded-2xl hover:border-amber-500/60 transition-all text-left"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-zinc-800 flex-shrink-0 border border-zinc-700">
                    <img src={selectedDesign.image_url} alt={selectedDesign.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-black uppercase tracking-widest text-amber-400">{selectedDesign.name}</p>
                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mt-0.5 capitalize">{selectedDesign.sleeve === 'long' ? 'Long' : 'Short'} sleeves print</p>
                  </div>
                  <span className="px-3 py-1.5 bg-amber-500 text-black text-[10px] font-black uppercase tracking-widest rounded-xl">Selected</span>
                </button>
              ) : (
                <button
                  onClick={() => setIsDesignPickerOpen(true)}
                  disabled={!selectedSize}
                  className={`w-full py-4 flex items-center justify-center gap-2 border-2 border-dashed rounded-2xl text-xs font-black uppercase tracking-widest transition-all duration-300 ${selectedSize
                    ? 'border-amber-500/40 text-amber-500/90 hover:border-amber-500 hover:bg-amber-500/10'
                    : 'border-zinc-800 text-zinc-700 cursor-not-allowed'
                    }`}
                >
                  <Palette size={16} />
                  {selectedSize ? 'Select a print for your shirt' : 'Pick a size first to unlock prints'}
                </button>
              )}
            </div>
          )}

          <div className="pt-4">
            <button
              onClick={handleAdd}
              disabled={isAdded}
              className={`
                w-full py-5 px-8 flex items-center justify-center gap-3 font-bold uppercase tracking-widest transition-all duration-300
                ${isAdded
                  ? 'bg-green-600 text-white'
                  : 'bg-white text-black hover:bg-zinc-200 shadow-lg shadow-white/5'
                }
              `}
            >
              {isAdded ? (
                <>
                  <Check className="w-5 h-5" /> ADDED TO CART
                </>
              ) : (
                <>
                  <ShoppingCart className="w-5 h-5" /> ADD TO CART
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* You Might Also Like Section */}
      {relatedProducts.length > 0 && (
        <div className="max-w-7xl mx-auto w-full mt-32 border-t border-zinc-900 pt-16 animate-in fade-in slide-in-from-bottom-8 duration-700">
          <div className="flex items-center gap-6 mb-12">
            <h3 className="text-2xl font-display font-black text-white uppercase tracking-[0.3em] whitespace-nowrap">
              You Might Also Like
            </h3>
            <div className="h-px bg-zinc-800 flex-1"></div>
          </div>
          <div className="product-grid">
            {relatedProducts.map((p) => (
              <div
                key={p.id}
                className="group relative flex flex-col cursor-pointer"
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  onProductClick(p);
                }}
              >
                <div className="relative w-full aspect-[3/4] overflow-hidden bg-zinc-900 border border-zinc-800 group-hover:border-amber-500/30 transition-all duration-700">
                  <img
                    src={p.image}
                    alt={p.name}
                    className="w-full h-full object-cover transition-all duration-1000 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
                </div>
                <div className="pt-6 flex justify-between items-start text-left">
                  <div className="flex-1 pr-4">
                    <span className="block text-[10px] text-zinc-500 uppercase tracking-[0.2em] mb-2">{p.category}</span>
                    <h3 className="text-lg font-bold text-white font-display tracking-wide group-hover:text-amber-500 transition-colors duration-300">
                      {p.name}
                    </h3>
                    {p.sizes && p.sizes.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {p.sizes.map(size => {
                          const isRelShirt = isShirtLike(p);
                          const relSizes = isRelShirt ? productSizesFor(p, settings) : (p.sizes || []);
                          if (!relSizes.includes(size)) return null;
                          return (
                            <span key={size} className="text-[9px] font-black uppercase tracking-wider border flex items-center justify-center min-w-[1.5rem] px-1 py-0.5 transition-colors duration-300 text-zinc-500 border-zinc-800 group-hover:border-amber-500/30 group-hover:text-amber-500/70 bg-transparent">
                              {size}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col items-end border-b border-zinc-800 pb-1 group-hover:border-amber-500/50 transition-colors duration-300">
                    <span className="text-base font-mono text-zinc-300 group-hover:text-amber-500 transition-colors duration-300">
                      EGP {effectivePrice(p, now).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sizing Sheet: Size Guide + Size Recommendation with quick switching */}
      {sizeSheet && (
        <div className="fixed inset-0 z-[200] flex justify-center items-center p-6">
          <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={() => setSizeSheet(null)}></div>
          <div className={`relative bg-zinc-950 border border-zinc-900 rounded-[1.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300 ${sizeSheet === 'guide' ? 'w-full max-w-3xl' : 'w-full max-w-sm'}`}>
            <div className="p-4 border-b border-zinc-900 bg-zinc-900/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {sizeSheet === 'guide' ? <Ruler className="text-amber-500" size={16} /> : <Sparkles className="text-amber-500" size={16} />}
                  <h3 className="font-display font-black uppercase tracking-tighter text-base text-white">
                    {sizeSheet === 'guide' ? 'Size Guide' : 'Size Recommendation'}
                  </h3>
                </div>
                <button onClick={() => setSizeSheet(null)} className="p-1.5 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-all text-zinc-400 hover:text-white">
                  <X size={14} />
                </button>
              </div>

              {/* Quick switch tabs */}
              <div className="grid grid-cols-2 gap-2 mt-4 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                <button
                  onClick={() => setSizeSheet('guide')}
                  className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${sizeSheet === 'guide' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                >
                  <span className="flex items-center justify-center gap-1.5"><Ruler size={12} /> Size Guide</span>
                </button>
                <button
                  onClick={() => setSizeSheet('rec')}
                  className={`py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${sizeSheet === 'rec' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                >
                  <span className="flex items-center justify-center gap-1.5"><Sparkles size={12} /> Size Recommendation</span>
                </button>
              </div>
            </div>

            <div className="overflow-y-auto max-h-[70vh] custom-scrollbar">
              {sizeSheet === 'guide' ? (
                settings?.global_size_guide_url ? (
                  <div className="p-6 flex justify-center">
                    <img src={settings.global_size_guide_url} alt="Size Guide" className="max-w-full h-auto rounded-xl" />
                  </div>
                ) : (
                  <div className="p-12 text-center">
                    <p className="text-zinc-600 text-[10px] font-black uppercase tracking-widest">No size guide image added yet.</p>
                    <p className="text-zinc-800 text-[9px] font-bold uppercase tracking-widest mt-2">Ask the store owner to add one in Admin &gt; Settings.</p>
                  </div>
                )
              ) : (
                <div className="p-5 space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Your Height (cm)</label>
                    <input
                      type="number"
                      value={recHeight}
                      onChange={(e) => { setRecHeight(e.target.value); setRecResult(''); }}
                      placeholder="e.g. 175"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-sm font-mono text-white focus:border-amber-500 outline-none transition-all shadow-inner"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Your Weight (kg)</label>
                    <input
                      type="number"
                      value={recWeight}
                      onChange={(e) => { setRecWeight(e.target.value); setRecResult(''); }}
                      placeholder="e.g. 65"
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-sm font-mono text-white focus:border-amber-500 outline-none transition-all shadow-inner"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Fit Preference</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => { setRecFit('regular'); setRecResult(''); }}
                        className={`p-2 rounded-xl border text-center transition-all ${recFit === 'regular' ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}
                      >
                        <span className="block text-[10px] font-black uppercase tracking-widest">Regular</span>
                        <span className="block text-[8px] uppercase tracking-wide font-bold opacity-70 mt-0.5">Normal fit</span>
                      </button>
                      <button
                        onClick={() => { setRecFit('compressed'); setRecResult(''); }}
                        className={`p-2 rounded-xl border text-center transition-all ${recFit === 'compressed' ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-700'}`}
                      >
                        <span className="block text-[10px] font-black uppercase tracking-widest">Compressed</span>
                        <span className="block text-[8px] uppercase tracking-wide font-bold opacity-70 mt-0.5">Tight fit</span>
                      </button>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      const h = Number(recHeight);
                      const w = Number(recWeight);
                      if (!h || !w || h < 120 || h > 240 || w < 25 || w > 250) {
                        alert('Please enter a valid height (120-240 cm) and weight (25-250 kg).');
                        return;
                      }
                      setRecResult(computeRecommendedSize(h, w, recFit, settings.size_recommendation?.sizes, product.sizes || []));
                    }}
                    className="w-full py-3 bg-amber-500 text-black rounded-xl font-black uppercase tracking-widest text-xs hover:bg-amber-400 transition-all flex items-center justify-center gap-2"
                  >
                    <Zap size={14} /> Find My Size
                  </button>

                  {recResult && (
                    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 border border-amber-500/40 bg-amber-500/10 rounded-xl p-3.5 text-center">
                      <p className="text-[9px] font-black uppercase tracking-widest text-amber-500/80 mb-0.5">Your Recommended Size</p>
                      <p className="text-3xl font-black text-white font-display mb-1">{recResult}</p>
                      <p className="text-[8px] uppercase tracking-wider text-zinc-500 font-bold">
                        {recFit === 'compressed' ? 'Compressed fit - snug and athletic.' : 'Regular fit - comfortable and true to size.'}
                      </p>
                      {displaySizes.includes(recResult) && (
                        <button
                          onClick={() => { setSelectedSize(recResult); setSizeSheet(null); }}
                          className="mt-3 px-5 py-2.5 bg-amber-500 text-black rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-amber-400 transition-all"
                        >
                          Use This Size
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Choose Design modal — one page with all designs, grouped Short/Long sleeves */}
      {isDesignPickerOpen && (
        <div className="fixed inset-0 z-[210] flex justify-center items-center p-6">
          <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={() => setIsDesignPickerOpen(false)}></div>
          <div className="relative w-full max-w-3xl bg-zinc-950 border border-zinc-900 rounded-[1.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">
            <div className="p-4 border-b border-zinc-900 bg-zinc-900/10">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Palette className="text-amber-500" size={16} />
                  <h3 className="font-display font-black uppercase tracking-tighter text-base text-white">Choose Design</h3>
                  {shirtColor && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-[9px] font-black uppercase tracking-widest text-amber-400">{shirtColor} shirt</span>
                  )}
                </div>
                <button onClick={() => setIsDesignPickerOpen(false)} className="p-1.5 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-all text-zinc-400 hover:text-white">
                  <X size={14} />
                </button>
              </div>
              <p className="text-[9px] text-zinc-600 uppercase tracking-widest font-bold mt-2">
                Pick a design to view it in your size. Colors below each design show your options.
              </p>
            </div>

            <div className="overflow-y-auto max-h-[75vh] custom-scrollbar p-5 space-y-8">
              {(() => {
                const relevantDesigns = sleeve === 'long' ? longDesigns : shortDesigns;
                if (allEnabledDesigns.length === 0) {
                  return (
                    <div className="py-12 text-center">
                      <p className="text-zinc-600 text-[10px] font-black uppercase tracking-widest">No designs yet.</p>
                      <p className="text-zinc-800 text-[9px] font-bold uppercase tracking-widest mt-2">The store owner can add designs in Admin &gt; Designs.</p>
                    </div>
                  );
                }
                if (relevantDesigns.length === 0) {
                  return (
                    <div className="py-12 text-center">
                      <p className="text-zinc-600 text-[10px] font-black uppercase tracking-widest">No {sleeve === 'long' ? 'long-sleeve' : 'short-sleeve'} designs yet.</p>
                      <p className="text-zinc-800 text-[9px] font-bold uppercase tracking-widest mt-2">The store owner can add {sleeve === 'long' ? 'long-sleeve' : 'short-sleeve'} designs in Admin &gt; Designs.</p>
                    </div>
                  );
                }
                return (
                  <>
                    <div className="flex items-center gap-3 mb-4">
                      <span className={`w-1.5 h-6 ${sleeve === 'long' ? 'bg-sky-500' : 'bg-amber-500'} rounded-full`}></span>
                      <h4 className="text-sm font-display font-black uppercase tracking-tighter text-white">{sleeve === 'long' ? 'Long Sleeves' : 'Short Sleeves'}</h4>
                      <span className="px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-zinc-500">{relevantDesigns.length}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {relevantDesigns.map(d => (
                        <DesignCard key={d.id} d={d} shirtColor={shirtColor} selected={selectedDesign?.id === d.id} onPick={() => { setSelectedDesign(d); if (!selectedSize && displaySizes.length > 0) setSelectedSize(displaySizes[0]); setIsDesignPickerOpen(false); }} />
                      ))}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const COLOR_ICONS: { key: string; label: string; circle: string }[] = [
  { key: 'black', label: 'Black', circle: 'bg-zinc-950 border-zinc-500' },
  { key: 'red', label: 'Red', circle: 'bg-red-500 border-red-300' },
  { key: 'white', label: 'White', circle: 'bg-zinc-100 border-white' },
];

interface DesignCardProps {
  d: ShirtDesign;
  shirtColor?: ShirtColor;
  selected?: boolean;
  onPick: () => void;
}

const DesignCard: React.FC<DesignCardProps> = ({ d, shirtColor, selected, onPick }) => (
  <button
    onClick={onPick}
    className={`group relative rounded-2xl overflow-hidden border-2 transition-all text-left ${selected ? 'border-amber-500 shadow-lg shadow-amber-500/20' : 'border-zinc-800 hover:border-zinc-600'}`}
  >
    <div className="aspect-square bg-zinc-900">
      <img src={d.image_url} alt={d.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
    </div>
    {d.back_image_url && (
      <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-md bg-black/80 border border-zinc-700 text-[8px] font-black uppercase tracking-widest text-amber-400">
        FRONT + BACK
      </div>
    )}
    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/85 to-transparent p-3 pt-8">
      <p className="text-xs font-bold bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 truncate transition-all duration-500 group-hover:tracking-widest group-hover:drop-shadow-[0_0_10px_rgba(245,158,11,0.7)]">
        {d.name}
      </p>
      {/* Color icons under the design */}
      <div className="flex items-center gap-1.5 mt-2">
        {COLOR_ICONS.map(c => (
          <span
            key={c.key}
            title={`${c.label} shirt`}
            className={`w-5 h-5 rounded-full border-2 ${c.circle} ${shirtColor === c.key ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-zinc-950' : ''} transition-transform duration-300 hover:scale-125`}
          />
        ))}
      </div>
    </div>
    {selected && (
      <div className="absolute top-2 right-2 p-1.5 bg-amber-500 text-black rounded-full">
        <Check size={12} />
      </div>
    )}
  </button>
);

// Utils
const SIZE_LADDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'XXXL'];

function computeRecommendedSize(heightCm: number, weightKg: number, fit: 'regular' | 'compressed', chart?: SizeRecRow[], productSizes: string[] = []) {
  const rows: SizeRecRow[] = (chart && chart.length) ? chart : DEFAULT_SIZE_RECOMMENDATION_SIZES;

  let idx = rows.findIndex(r => weightKg >= r.weight_min && weightKg <= r.weight_max);
  if (idx === -1) {
    idx = 0;
    let best = Infinity;
    rows.forEach((r, i) => {
      const d = Math.abs(weightKg - (r.weight_min + r.weight_max) / 2);
      if (d < best) { best = d; idx = i; }
    });
  }

  if (heightCm > rows[idx].height_max + 5) {
    idx = Math.min(idx + 1, rows.length - 1);
  }

  if (fit === 'compressed') {
    idx = Math.max(idx - 1, 0);
  }

  const ladderIdx = SIZE_LADDER.indexOf(rows[idx].size) !== -1 ? SIZE_LADDER.indexOf(rows[idx].size) : idx;

  if (productSizes && productSizes.length > 0) {
    let chosen = rows[idx].size;
    let bestDiff = Infinity;
    productSizes.forEach(s => {
      const vi = SIZE_LADDER.indexOf(s);
      if (vi !== -1) {
        const d = Math.abs(vi - ladderIdx);
        if (d < bestDiff) { bestDiff = d; chosen = s; }
      }
    });
    return chosen;
  }

  return rows[idx].size;
}

function getTotalStock(product: Product, settings?: SiteSettings | null) {
  return totalProductStock(product, settings);
}

export default ProductDetails;
