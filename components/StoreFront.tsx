import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Product, ViewState, HomepageSection, Review, SiteSettings, PrintedWork } from '../types';
import { ShoppingCart, Eye, Plus, ArrowRight, Star, Quote, Zap, X, ChevronLeft, ChevronRight, Images, Play, Shirt } from 'lucide-react';
import { productSizesFor, visibleStockColors, colorStockFor, totalProductStock, colorImagesFor, isProductSoldOut } from '../lib/shirtStock';
import { isSaleActive } from '../lib/sale';
import { reviewPhotos } from '../lib/reviews';
import { listPrints, printPhotos, printVideo } from '../lib/prints';
import { usePhotoCycle, usePreloadImages } from '../lib/usePhotoCycle';
import { productShots, revealChip, Shot } from '../lib/photos';
import PyramidHero from './PyramidHero';

type StoreMode = 'home' | 'shop' | 'best-sellers' | 'new-arrivals' | 'sale';

interface StoreFrontProps {
  products: Product[];
  sections: HomepageSection[];
  mode?: StoreMode;
  reviews?: Review[];
  settings?: SiteSettings | null;
  onAddToCart: (p: Product) => void;
  onProductClick: (p: Product, color?: string) => void;
  onNavigate: (view: ViewState) => void;
}

// Full screen view of a customer's photos. Arrow keys and the on screen
// buttons both work, Escape closes, and the arrows are left out entirely when
// there is only one photo so the controls never lie about what can be done.
const PhotoLightbox: React.FC<{
  photos: string[];
  start: number;
  name: string;
  onClose: () => void;
}> = ({ photos, start, name, onClose }) => {
  const [i, setI] = useState(start);
  const many = photos.length > 1;

  useEffect(() => {
    setI(start);
  }, [start, photos]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!many) return;
      if (e.key === 'ArrowRight') setI(v => (v + 1) % photos.length);
      if (e.key === 'ArrowLeft') setI(v => (v - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    // The page behind must not scroll while the photos are open.
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [many, photos.length, onClose]);

  return (
    <div className="fixed inset-0 z-[120] bg-black/95 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300" onClick={onClose}>
      <div className="absolute top-5 right-5 flex items-center gap-4 z-10">
        {many && (
          <span className="text-[10px] font-black uppercase tracking-widest text-white/70">{i + 1} / {photos.length}</span>
        )}
        <button onClick={onClose} className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors" title="Close" aria-label="Close photos">
          <X size={20} />
        </button>
      </div>

      <div className="relative max-w-4xl w-full flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
        <img src={photos[i]} alt={`${name}'s photo ${i + 1}`} className="max-h-[80vh] w-auto max-w-full object-contain rounded-2xl" />

        {many && (
          <>
            <button
              onClick={() => setI(v => (v - 1 + photos.length) % photos.length)}
              className="absolute -left-4 sm:-left-14 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Previous photo"
              aria-label="Previous photo"
            >
              <ChevronLeft size={24} />
            </button>
            <button
              onClick={() => setI(v => (v + 1) % photos.length)}
              className="absolute -right-4 sm:-right-14 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Next photo"
              aria-label="Next photo"
            >
              <ChevronRight size={24} />
            </button>
          </>
        )}

        <p className="absolute -bottom-10 left-1/2 -translate-x-1/2 text-[10px] font-black uppercase tracking-widest text-white/60 whitespace-nowrap">
          {name}
        </p>
      </div>
    </div>
  );
};

// A customer's printed shirt, playing in a full screen player. Escape and a
// click on the dark area close it, the page behind stops scrolling, and the
// video is never left playing once it is gone.
const PrintVideoPlayer: React.FC<{
  video: string;
  poster?: string;
  name: string;
  caption: string;
  onClose: () => void;
}> = ({ video, poster, name, caption, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/95 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-300"
      onClick={onClose}
    >
      <button
        onClick={onClose}
        className="absolute top-6 right-6 z-10 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
        aria-label="Close video"
      >
        <X size={20} />
      </button>
      <div className="max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
        <video
          src={video}
          poster={poster}
          controls
          autoPlay
          playsInline
          className="w-full max-h-[80vh] rounded-2xl border border-zinc-800 bg-black"
        />
        <div className="mt-5 text-center">
          <p className="text-white font-bold uppercase tracking-wider text-sm">{name}</p>
          <p className="text-zinc-500 text-xs mt-1">{caption}</p>
        </div>
      </div>
    </div>
  );
};

const StoreFront: React.FC<StoreFrontProps> = ({ products, sections, mode = 'home', reviews = [], settings = null, onAddToCart, onProductClick, onNavigate }) => {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [sleeveFilter, setSleeveFilter] = useState<'all' | 'short' | 'long'>('all');
  // Which customer's photos are open full screen, and which one we are on.
  const [lightbox, setLightbox] = useState<{ photos: string[]; start: number; name: string } | null>(null);
const [playingPrint, setPlayingPrint] = useState<{ work: PrintedWork; video: string; photos: string[] } | null>(null);
// Printing work shown to visitors, tidied and newest first. Only entries the
// admin has left switched on are shown.
const printedWork = useMemo(() => listPrints(settings?.printed_work).filter(w => w.is_enabled), [settings?.printed_work]);

  // A product is "short" unless it is explicitly tagged long-sleeve.
  const sleeveMatches = (p: any) => {
    if (sleeveFilter === 'all') return true;
    const tags = (p.tags || []).map((t: string) => t.toLowerCase());
    return sleeveFilter === 'long' ? tags.includes('long-sleeve') : !tags.includes('long-sleeve');
  };
  useEffect(() => {
    let requestId: number;
    const handleScroll = () => {
      requestId = requestAnimationFrame(() => {
        const scrollY = window.scrollY;
        const vh = window.innerHeight;
        const start = vh * 0.1;
        const end = vh * 0.8;
        const p = (scrollY - start) / (end - start);
        setScrollProgress(Math.max(0, Math.min(p, 1)));
      });
    };

    window.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(requestId);
    };
  }, []);

  // Show all enabled products
  const displayProducts = products;

  // Standalone shop pages (Best Sellers / New Arrivals / Sale)
  if (mode === 'best-sellers' || mode === 'new-arrivals' || mode === 'sale') {
    const items = mode === 'best-sellers'
      ? displayProducts.filter(p => p.category === 'Best Sellers')
      : mode === 'new-arrivals'
        ? displayProducts.filter(p => p.category === 'New Arrivals')
        : displayProducts.filter(p => p.is_on_sale);
    const config = mode === 'best-sellers'
      ? { tagline: 'The Most Claimed Relics', title: 'Best Sellers', empty: 'No relics have risen to best-seller status yet.' }
      : mode === 'new-arrivals'
        ? { tagline: 'Freshly Forged', title: 'New Arrivals', empty: 'No new relics have been unveiled yet.' }
        : { tagline: 'Sacred Offerings', title: 'Sale', empty: 'No offerings are on sale right now.' };

    return (
      <div className="relative min-h-screen font-sans pt-36 pb-32 px-4 md:px-8 lg:px-16">
        <div className="max-w-[1400px] mx-auto">
          <header className="mb-20 text-center animate-in fade-in duration-700">
            <span className="text-amber-500/80 text-xs font-bold uppercase tracking-[0.5em]">{config.tagline}</span>
            <h1 className="mt-5 text-5xl md:text-7xl font-display font-black uppercase tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-200 to-zinc-600 drop-shadow-2xl">
              {config.title}
            </h1>
            <div className="w-16 h-[2px] bg-amber-500 mx-auto mt-8 opacity-60 shadow-[0_0_15px_rgba(245,158,11,0.8)]"></div>
          </header>

          {items.length > 0 ? (
            <div className="product-grid">
              {items.map((product, index) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  settings={settings}
                  itemProgress={1}
                  isOutOfStock={isProductSoldOut(product, settings)}
                  hasHoverImage={product.media && product.media.length > 0}
                  discount={product.sale_price && product.price > 0 ? Math.round((1 - product.sale_price / product.price) * 100) : 0}
                  onProductClick={onProductClick}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          ) : (
            <div className="py-24 text-center border border-zinc-900 rounded-3xl bg-zinc-950/30">
              <ShoppingCart className="w-12 h-12 text-zinc-800 mx-auto mb-4 opacity-50" />
              <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">{config.empty}</p>
              <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Assign items in the Admin Panel to fill this vault.</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Standalone Shop page (all products grouped by category)
  if (mode === 'shop') {
    const isSpecial = (c: unknown) => (c as string).toLowerCase() === 'best sellers' || (c as string).toLowerCase() === 'new arrivals';
    const categories = Array.from(new Set(displayProducts.map(p => p.category))).filter(c => !isSpecial(c));
    const sleeveProducts = displayProducts.filter(sleeveMatches);
    const filteredProducts = sleeveFilter === 'all' ? displayProducts : displayProducts.filter(sleeveMatches);
    const filteredCategories = Array.from(new Set(filteredProducts.map(p => p.category))).filter(c => !isSpecial(c));

    return (
      <div className="relative min-h-screen font-sans pt-36 pb-12 px-4 md:px-8 lg:px-16">
        <div className="max-w-[1400px] mx-auto">
          <header className="mb-20 text-center animate-in fade-in duration-700">
            <span className="text-amber-500/80 text-xs font-bold uppercase tracking-[0.5em]">The Complete Armory</span>
            <h1 className="mt-5 text-5xl md:text-7xl font-display font-black uppercase tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-200 to-zinc-600 drop-shadow-2xl">
{sleeveFilter === 'all' ? 'Shop' : sleeveFilter === 'short' ? 'Short Sleeves' : 'Long Sleeves'}
            </h1>
            <div className="w-16 h-[2px] bg-amber-500 mx-auto mt-8 opacity-60 shadow-[0_0_15px_rgba(245,158,11,0.8)]"></div>
          </header>

          {/* Sleeve type filter bar — All / Short / Long */}
          <div className="flex justify-center gap-3 mb-16 flex-wrap animate-in fade-in duration-700">
            {([
              { key: 'all', label: 'All Products', dot: null },
              { key: 'short', label: 'Short Sleeves', dot: 'bg-amber-500' },
              { key: 'long', label: 'Long Sleeves', dot: 'bg-sky-500' },
            ] as { key: 'all' | 'short' | 'long'; label: string; dot: string | null }[]).map(opt => (
              <button
                key={opt.key}
                onClick={() => setSleeveFilter(opt.key)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-full border text-[11px] font-black uppercase tracking-[0.2em] transition-all duration-300 ${
                  sleeveFilter === opt.key
                    ? 'border-amber-500 bg-amber-500/10 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.25)]'
                    : 'border-zinc-800 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300'
                }`}
              >
                {opt.dot && <span className={`w-2 h-2 rounded-full ${opt.dot} ${sleeveFilter === opt.key ? 'opacity-100' : 'opacity-50'}`}></span>}
                {opt.label}
              </button>
            ))}
          </div>

          {filteredProducts.length > 0 ? (
            <div className="product-grid">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  settings={settings}
                  itemProgress={1}
                  isOutOfStock={isProductSoldOut(product, settings)}
                  hasHoverImage={(product.media || []).length > 0}
                  discount={product.sale_price && product.price > 0
                    ? Math.round((1 - product.sale_price / product.price) * 100)
                    : 0}
                  onProductClick={onProductClick}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          ) : (
            <div className="py-24 text-center border border-zinc-900 rounded-3xl bg-zinc-950/30">
              <ShoppingCart className="w-12 h-12 text-zinc-800 mx-auto mb-4 opacity-50" />
              <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">The Armory is currently being restocked...</p>
              <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Ensure products are "ENABLED" in the Admin Panel to show them here.</p>
            </div>
          )}
        </div>

        <footer className="bg-zinc-950 border-t border-zinc-900 py-16 text-center mt-24">
          <div className="max-w-7xl mx-auto px-6">
            <h2 className="text-3xl font-display font-black text-white mb-8 tracking-tighter opacity-20 hover:opacity-100 transition-opacity duration-700 cursor-default">GYMPYRAMIDS</h2>
            <div className="flex flex-wrap justify-center gap-8 md:gap-16 mb-12 text-xs font-bold uppercase tracking-widest text-zinc-600">
              <button onClick={() => onNavigate(ViewState.ABOUT)} className="hover:text-amber-500 transition-colors">ABOUT</button>
              <button onClick={() => onNavigate(ViewState.CONTACT)} className="hover:text-amber-500 transition-colors">CONTACT</button>
              <button onClick={() => onNavigate(ViewState.SHOP)} className="hover:text-amber-500 transition-colors">SHOP</button>
            </div>
            <SocialIcons />
            <p className="text-[10px] tracking-[0.2em] uppercase text-zinc-800">
© 2026 GYMPYRAMIDS. Stay Stunned.
            </p>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen font-sans">

      {/* Hero Animation */}
      <PyramidHero onExplore={() => { }} />


      {/* Product Section Wrapper */}
      <div
        className="relative z-20 w-full min-h-screen -mt-[100vh]"
      >
        <div className="pt-[70vh] pb-32 px-4 md:px-8 lg:px-16 text-left">
          <div className="max-w-[1400px] mx-auto pointer-events-auto">

            {/* Dynamic Sections from CMS */}
            {sections.filter(s => s.is_enabled).sort((a, b) => a.sort_order - b.sort_order).map((section) => (
              <div key={section.id} className="mb-32">
                <div className="mb-12">
                  <h2 className="text-2xl font-display uppercase tracking-[0.3em] text-white/50">{section.title}</h2>
                  <div className="h-px bg-white/10 w-32 mt-4" />
                </div>
                {/* Section content would go here based on type */}
              </div>
            ))}

            {/* Default Collection Header */}
            <div id="shop-section" className="mb-24" />

            {/* NEW ARRIVALS Section - Auto collected */}
            {displayProducts.filter(p => p.category === 'New Arrivals').length > 0 && (
              <section id="new-arrivals-section" className="mb-32 relative">
                <style>{`
                  @keyframes naBorderSpin { to { transform: rotate(360deg); } }
                  @keyframes naShine {
                    0%, 100% { transform: translateX(-160%) skewX(-20deg); }
                    60%, 75% { transform: translateX(220%) skewX(-20deg); }
                  }
                  @keyframes naFloat {
                    0%, 100% { transform: translateY(0) rotate(0deg); }
                    50% { transform: translateY(-10px) rotate(3deg); }
                  }
                  @keyframes naPulseGlow {
                    0%, 100% { opacity: 0.35; }
                    50% { opacity: 0.9; }
                  }
                `}</style>

                <div className="relative mx-auto max-w-[220px] sm:max-w-none mb-12">
                  {/* Rotating animated armor ring */}
                  <div className="absolute inset-0 -m-2 overflow-hidden rounded-[2rem] pointer-events-none">
                    <div
                      className="absolute inset-0"
                      style={{
                        background: 'conic-gradient(from 0deg, transparent 0deg, rgba(245,158,11,0.5) 40deg, transparent 90deg, transparent 180deg, rgba(245,158,11,0.4) 240deg, transparent 300deg)',
                        animation: 'naBorderSpin 7s linear infinite'
                      }}
                    />
                  </div>

                  <div className="relative flex flex-col items-center text-center border border-amber-500/40 bg-zinc-950/80 backdrop-blur-xl rounded-[2rem] px-10 py-12 overflow-hidden">
                    <div className="absolute inset-0 bg-gradient-to-b from-amber-500/10 via-transparent to-transparent pointer-events-none" style={{ animation: 'naPulseGlow 4s ease-in-out infinite' }}></div>
                    <span className="relative inline-flex items-center gap-2 px-4 py-1.5 border border-amber-400/50 bg-amber-500/10 text-amber-300 text-[10px] font-black uppercase tracking-[0.4em] mb-5 shadow-[0_0_25px_rgba(245,158,11,0.3)]">
                      <span style={{ animation: 'naFloat 3.5s ease-in-out infinite' }}>✦</span>
                      Freshly Forged
                    </span>
                    <h2 className="relative text-3xl sm:text-5xl font-display font-black uppercase tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-white to-amber-300">
                      New Arrivals
                    </h2>
                    <div className="relative w-16 h-[2px] bg-amber-500/60 mx-auto mt-5"></div>
                    <button
                      onClick={() => onNavigate(ViewState.NEW_ARRIVALS)}
                      className="group relative mt-6 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.35em] text-white/70 hover:text-amber-400 transition-colors overflow-hidden"
                    >
                      <span className="absolute inset-x-0 top-full h-px bg-gradient-to-r from-transparent via-amber-500 to-transparent"></span>
                      Explore the Vault
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1.5" />
                    </button>
                  </div>
                </div>

                <div className="product-grid relative">
                  {displayProducts
                    .filter(p => p.category === 'New Arrivals')
                    .map((product, index) => {
                      const staggerOffset = index * 0.05;
                      let itemProgress = (scrollProgress - 0.05 - staggerOffset) * 1.6;
                      itemProgress = Math.max(0, Math.min(itemProgress, 1));
                      const isOutOfStock = isProductSoldOut(product, settings);
                      const hasHoverImage = product.media && product.media.length > 0;
                      const discount = product.sale_price && product.price > 0
                        ? Math.round((1 - product.sale_price / product.price) * 100)
                        : 0;

                      return (
                        <ProductCard
                          key={product.id}
                          product={product}
                          settings={settings}
                          itemProgress={itemProgress}
                          isOutOfStock={isOutOfStock}
                          hasHoverImage={hasHoverImage}
                          discount={discount}
                          onProductClick={onProductClick}
                          onAddToCart={onAddToCart}
                        />
                      );
                    })}
                </div>
              </section>
            )}

            {/* BEST SELLERS Section - Auto collected */}
            {displayProducts.filter(p => p.category === 'Best Sellers').length > 0 && (
              <div className="mb-32">
                <div className="flex items-center gap-6 mb-12">
                  <span className="px-3 py-1.5 text-amber-500 text-xs font-black uppercase tracking-[0.3em] border border-amber-500/50 bg-amber-500/10 shadow-[0_0_20px_rgba(245,158,11,0.25)]">
                    ▲ Best Sellers
                  </span>
                  <h3 className="text-2xl font-display font-black text-white uppercase tracking-[0.3em] whitespace-nowrap">
                    Best Sellers
                  </h3>
                  <div className="h-px bg-gradient-to-r from-amber-500/50 to-zinc-800 flex-1"></div>
                </div>

                <div className="product-grid">
                  {displayProducts.filter(p => p.category === 'Best Sellers').map((product, index) => {
                    const staggerOffset = index * 0.05;
                    let itemProgress = (scrollProgress - staggerOffset) * 1.5;
                    itemProgress = Math.max(0, Math.min(itemProgress, 1));
                    const isOutOfStock = isProductSoldOut(product, settings);
                    const hasHoverImage = product.media && product.media.length > 0;
                    const discount = product.sale_price && product.price > 0
                      ? Math.round((1 - product.sale_price / product.price) * 100)
                      : 0;

                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        settings={settings}
                        itemProgress={itemProgress}
                        isOutOfStock={isOutOfStock}
                        hasHoverImage={hasHoverImage}
                        discount={discount}
                        onProductClick={onProductClick}
                        onAddToCart={onAddToCart}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* SALE Section - Auto collected */}
            {displayProducts.filter(p => p.is_on_sale).length > 0 && (
              <div className="mb-32">
                <div className="flex items-center gap-6 mb-12">
                  <span className="px-3 py-1.5 bg-red-600 text-white text-xs font-black uppercase tracking-[0.3em] rounded shadow-[0_0_20px_rgba(220,38,38,0.4)]">
                    Sale
                  </span>
                  <h3 className="text-2xl font-display font-black text-white uppercase tracking-[0.3em] whitespace-nowrap">
                    Sale
                  </h3>
                  <div className="h-px bg-gradient-to-r from-red-600/50 to-zinc-800 flex-1"></div>
                </div>

                <div className="product-grid">
                  {displayProducts.filter(p => p.is_on_sale).map((product, index) => {
                    const staggerOffset = index * 0.05;
                    let itemProgress = (scrollProgress - staggerOffset) * 1.5;
                    itemProgress = Math.max(0, Math.min(itemProgress, 1));
                    const isOutOfStock = isProductSoldOut(product, settings);
                    const hasHoverImage = product.media && product.media.length > 0;
                    const discount = product.sale_price && product.price > 0
                      ? Math.round((1 - product.sale_price / product.price) * 100)
                      : 0;

                    return (
                      <ProductCard
                        key={product.id}
                        product={product}
                        settings={settings}
                        itemProgress={itemProgress}
                        isOutOfStock={isOutOfStock}
                        hasHoverImage={hasHoverImage}
                        discount={discount}
                        onProductClick={onProductClick}
                        onAddToCart={onAddToCart}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {displayProducts.length === 0 && (
                <div className="py-20 text-center border border-zinc-900 rounded-3xl bg-zinc-950/20 backdrop-blur-sm">
                   <ShoppingCart className="w-12 h-12 text-zinc-800 mx-auto mb-4 opacity-50" />
                   <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">The Armory is currently being restocked...</p>
                   <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Ensure products are "ENABLED" in the Admin Panel to show them here.</p>
                </div>
              )}

            {/* CUSTOMER REVIEWS Section */}
            <div className="mt-16">
              <div className="flex items-center gap-6 mb-12">
                <h3 className="text-2xl font-display font-black text-white uppercase tracking-[0.3em] whitespace-nowrap">
                  Customer Reviews
                </h3>
                <div className="h-px bg-gradient-to-r from-amber-500/50 to-zinc-800 flex-1"></div>
              </div>

              {reviews.filter(r => r.is_enabled).length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {reviews.filter(r => r.is_enabled).slice(0, 6).map((review, index) => (
                    <div
                      key={review.id}
                      className="relative bg-zinc-950 border border-zinc-900 rounded-3xl p-8 hover:border-amber-500/30 hover:-translate-y-1 transition-all duration-500"
                      style={{ transitionDelay: `${index * 30}ms` }}
                    >
                      <Quote className="w-8 h-8 text-amber-500/20 absolute top-6 right-6" />
                      <div className="flex items-center gap-4 mb-6">
                        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-500/40 to-amber-900/20 border border-amber-500/40 flex items-center justify-center text-amber-400 font-black uppercase text-lg">
                          {review.customer_name.charAt(0) || '?'}
                        </div>
                        <div>
                          <p className="font-bold uppercase tracking-wider text-sm">{review.customer_name}</p>
                          <div className="flex items-center gap-1 mt-1">
                            {[1, 2, 3, 4, 5].map((i) => (
                              <Star
                                key={i}
                                size={14}
                                className={i <= review.rating ? 'text-amber-500 fill-amber-500' : 'text-zinc-700'}
                                strokeWidth={i <= review.rating ? 0 : 2}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      {(() => {
                        const photos = reviewPhotos(review);
                        return photos.length > 0 && (
                          <div className="mb-6">
                            <button
                              onClick={() => setLightbox({ photos, start: 0, name: review.customer_name })}
                              className="relative block w-full aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 group/photo cursor-zoom-in hover:border-amber-500/40 transition-all"
                            >
                              <img src={photos[0]} alt={`${review.product_name || 'Purchased item'}`} className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-700 group-hover/photo:scale-105" />
                              {photos.length > 1 && (
                                <span className="absolute bottom-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm border border-white/10 text-[10px] font-black uppercase tracking-widest text-white">
                                  <Images size={12} /> {photos.length} photos
                                </span>
                              )}
                            </button>
                            {photos.length > 1 && (
                              <div className="flex gap-2 mt-2 overflow-x-auto pb-1">
                                {photos.map((url, i) => (
                                  <button
                                    key={`${url}-${i}`}
                                    onClick={() => setLightbox({ photos, start: i, name: review.customer_name })}
                                    className="flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 transition-all hover:border-amber-500"
                                    style={{ borderColor: i === 0 ? 'rgba(245,158,11,0.6)' : 'transparent' }}
                                    title={`View photo ${i + 1}`}
                                  >
                                    <img src={url} alt="" className="w-full h-full object-cover" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      <p className="text-sm text-zinc-400 leading-relaxed">“{review.comment}”</p>
                      {review.product_name && (
                        <p className="mt-6 text-[10px] text-zinc-600 uppercase tracking-widest border-t border-zinc-900 pt-4">
                          Purchased: <span className="text-amber-500/80">{review.product_name}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-16 text-center border border-zinc-900 rounded-3xl bg-zinc-950/20">
                  <Star className="w-10 h-10 text-zinc-800 mx-auto mb-4 opacity-50" />
                  <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">No testimonies yet.</p>
                  <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Reviews added in the Admin Panel will rise here.</p>
                </div>
              )}
            </div>

            {lightbox && <PhotoLightbox photos={lightbox.photos} start={lightbox.start} name={lightbox.name} onClose={() => setLightbox(null)} />}

            {/* PRINTED FOR CUSTOMERS Section, sitting under Customer Reviews but
                kept in its own block so printing work is never mixed up with an
                ordinary review. */}
            {printedWork.length > 0 && (
              <div className="mt-24">
                <div className="flex items-center gap-6 mb-4">
                  <h3 className="text-2xl font-display font-black text-white uppercase tracking-[0.3em] whitespace-nowrap">
                    Printed For Customers
                  </h3>
                  <div className="h-px bg-gradient-to-r from-amber-500/50 to-zinc-800 flex-1"></div>
                </div>
                <p className="text-zinc-600 text-[10px] uppercase tracking-widest mb-12">
                  Shirts sent to us by customers, printed and returned
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {printedWork.map((work, index) => {
                    const photos = printPhotos(work);
                    const video = printVideo(work);
                    return (
                      <div
                        key={work.id}
                        className="relative bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden hover:border-amber-500/30 transition-all duration-500"
                        style={{ transitionDelay: `${index * 30}ms` }}
                      >
                        <div className="relative aspect-[4/5] bg-zinc-900">
                          {photos[0] ? (
                            <img src={photos[0]} alt={work.printed_text} className="w-full h-full object-cover" />
                          ) : video ? (
                            <video
                              src={video}
                              className="w-full h-full object-cover"
                              muted playsInline loop autoPlay preload="metadata"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-zinc-800"><Shirt size={32} /></div>
                          )}

                          {work.rating ? (
                            <div className="absolute top-3 left-3 flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((i) => (
                                <Star
                                  key={i}
                                  size={13}
                                  className={i <= (work.rating || 0) ? 'text-amber-500 fill-amber-500' : 'text-white/30'}
                                  strokeWidth={i <= (work.rating || 0) ? 0 : 2}
                                />
                              ))}
                            </div>
                          ) : null}

                          {/* A video opens in a proper player rather than playing
                              on its own, so the page stays quiet and the sound
                              only plays when the customer asks for it. */}
                          {video && (
                            <button
                              onClick={() => setPlayingPrint({ work, video, photos })}
                              className="absolute bottom-3 right-3 flex items-center gap-2 px-3 py-2 rounded-full bg-black/70 backdrop-blur-sm border border-white/15 text-white hover:bg-amber-500 hover:text-black hover:border-amber-400 transition-all"
                            >
                              <Play size={12} className="fill-current" /> Watch
                            </button>
                          )}

                          {photos.length > 1 && (
                            <button
                              onClick={() => setLightbox({ photos, start: 0, name: work.customer_name })}
                              className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/70 backdrop-blur-sm border border-white/10 text-[10px] font-black uppercase tracking-widest text-white"
                            >
                              <Images size={12} /> {photos.length} photos
                            </button>
                          )}
                        </div>

                        <div className="p-6">
                          <p className="font-bold uppercase tracking-wider text-sm text-white truncate">{work.customer_name}</p>
                          <p className="text-sm text-zinc-400 leading-relaxed mt-2">{work.printed_text}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {playingPrint && (
              <PrintVideoPlayer
                video={playingPrint.video}
                poster={playingPrint.photos[0]}
                name={playingPrint.work.customer_name}
                caption={playingPrint.work.printed_text}
                onClose={() => setPlayingPrint(null)}
              />
            )}

            {/* Bottom "Explore" Prompt */}
            <div className="mt-32 text-center">
              <button
                onClick={() => onNavigate(ViewState.ABOUT)}
                className="px-12 py-4 border border-zinc-800 hover:border-white text-zinc-500 hover:text-white uppercase tracking-[0.3em] text-xs font-bold transition-all duration-500 hover:bg-zinc-900"
              >
                LEGACY OF STRENGTH
              </button>
            </div>

          </div>
        </div>
      </div>

      <footer className="bg-zinc-950 border-t border-zinc-900 py-16 text-center relative z-20">
        <div className="max-w-7xl mx-auto px-6">
          <h2 className="text-3xl font-display font-black text-white mb-8 tracking-tighter opacity-20 hover:opacity-100 transition-opacity duration-700 cursor-default">GYMPYRAMIDS</h2>
          <div className="flex flex-wrap justify-center gap-8 md:gap-16 mb-12 text-xs font-bold uppercase tracking-widest text-zinc-600">
            <button onClick={() => onNavigate(ViewState.ABOUT)} className="hover:text-amber-500 transition-colors">ABOUT</button>
            <button onClick={() => onNavigate(ViewState.CONTACT)} className="hover:text-amber-500 transition-colors">CONTACT</button>
            <button onClick={() => onNavigate(ViewState.SHOP)} className="hover:text-amber-500 transition-colors">SHOP</button>
          </div>
          <SocialIcons />
          <p className="text-[10px] tracking-[0.2em] uppercase text-zinc-800">
            © 2026 GYMPYRAMIDS. Stay Stunned.
          </p>
        </div>
      </footer>
    </div>
  );
};

// Utils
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
function getTotalStock(product: Product, settings?: SiteSettings | null) {
  return totalProductStock(product, settings);
}

// Ancient Best Seller Mark
const Ankh = () => (
  <svg viewBox="0 0 12 12" className="w-2.5 h-2.5 shrink-0" fill="none">
    <path d="M6 1c1.2 0 2 .8 2 2s-1 1.6-2 1.6-2-.6-2-1.6S4.8 1 6 1z" fill="currentColor" />
    <path d="M6 4.8v5M4 8h4" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
  </svg>
);

const AncientMark: React.FC<{ product: Product }> = ({ product }) => {
  const isBestSeller = product.category === 'Best Sellers';
  const isAncient = isBestSeller && product.units_sold && product.units_sold > 0;

  return (
    <span className="block mb-2 group">
      {isAncient ? (
        <span className="inline-flex flex-wrap items-center gap-2">
          {/* Best Seller seal */}
          <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.3em] text-amber-400">
            <Ankh />
            Best Seller
            <span className="w-1 h-1 rotate-45 bg-amber-500/60 inline-block"></span>
          </span>
          {/* Forged count cartouche */}
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm text-[9px] font-black uppercase tracking-[0.2em] text-amber-500 bg-gradient-to-b from-amber-500/15 to-amber-500/5 border border-amber-500/40 relative overflow-hidden"
            style={{ boxShadow: '0 0 14px rgba(245,158,11,0.25), inset 0 0 8px rgba(245,158,11,0.12)' }}
          >
            <span className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-400/20 to-transparent" style={{ animation: 'ancientShine 3.2s ease-in-out infinite' }}></span>
            {product.units_sold} <span className="text-amber-400/90">pieces</span>
          </span>
          <style>{`
            @keyframes ancientShine {
              0%, 100% { transform: translateX(-120%); }
              50% { transform: translateX(120%); }
            }
          `}</style>
        </span>
      ) : (
        <span className="text-[10px] text-zinc-500 uppercase tracking-[0.2em]">
          {product.category}
        </span>
      )}
    </span>
  );
};

// Social Icons
const SocialIcons: React.FC = () => (
  <div className="flex justify-center items-center gap-5 mb-12">
    <a
      href="#"
      onClick={(e) => e.preventDefault()}
      aria-label="Instagram"
      className="w-10 h-10 rounded-full border border-zinc-800 hover:border-amber-500/60 bg-zinc-900/50 flex items-center justify-center text-zinc-500 hover:text-amber-400 transition-all duration-300 hover:-translate-y-1"
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.9.2 2.3.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.3.1 1.2.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.9-.4 2.3-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.3.4-1.2.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.9-.2-2.3-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.3C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.9.4-2.3.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.3-.4C8.4 2.2 8.8 2.2 12 2.2zm0 1.8c-3.1 0-3.5 0-4.7.1-1.1.1-1.7.2-2.1.4-.5.2-.9.4-1.2.8-.4.4-.6.7-.8 1.2-.2.4-.3 1-.4 2.1-.1 1.2-.1 1.6-.1 4.7s0 3.5.1 4.7c.1 1.1.2 1.7.4 2.1.2.5.4.9.8 1.2.4.4.7.6 1.2.8.4.2 1 .3 2.1.4 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c1.1-.1 1.7-.2 2.1-.4.5-.2.9-.4 1.2-.8.4-.4.6-.7.8-1.2.2-.4.3-1 .4-2.1.1-1.2.1-1.6.1-4.7s0-3.5-.1-4.7c-.1-1.1-.2-1.7-.4-2.1-.2-.5-.4-.9-.8-1.2-.4-.4-.7-.6-1.2-.8-.4-.2-1-.3-2.1-.4-1.2-.1-1.6-.1-4.7-.1zm0 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 1.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zm5.2-3a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/>
      </svg>
    </a>
    <a
      href="#"
      onClick={(e) => e.preventDefault()}
      aria-label="Facebook"
      className="w-10 h-10 rounded-full border border-zinc-800 hover:border-amber-500/60 bg-zinc-900/50 flex items-center justify-center text-zinc-500 hover:text-amber-400 transition-all duration-300 hover:-translate-y-1"
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M13.5 21v-8.2h2.8l.4-3.2h-3.2V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.3H7.3v3.2h2.8V21h3.4z"/>
      </svg>
    </a>
    <a
      href="#"
      onClick={(e) => e.preventDefault()}
      aria-label="TikTok"
      className="w-10 h-10 rounded-full border border-zinc-800 hover:border-amber-500/60 bg-zinc-900/50 flex items-center justify-center text-zinc-500 hover:text-amber-400 transition-all duration-300 hover:-translate-y-1"
    >
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
        <path d="M16.6 3c.3 1.8 1.4 3.1 3.4 3.3v2.7c-1.2 0-2.3-.4-3.4-1.1v5.8c0 3.3-2.3 5.6-5.4 5.6-3 0-5.3-2.3-5.3-5.3 0-2.9 2.3-5.3 5.5-5.3.3 0 .6 0 .9.1v2.9c-.3-.1-.6-.2-.9-.2-1.6 0-2.6 1.1-2.6 2.6 0 1.5 1 2.6 2.4 2.6 1.6 0 2.6-1.1 2.6-2.9V3h2.2z"/>
      </svg>
    </a>
  </div>
);

const ProductCard: React.FC<{
  product: Product;
  itemProgress: number;
  isOutOfStock: boolean;
  hasHoverImage: boolean;
  discount?: number;
  settings?: SiteSettings | null;
  onProductClick: (p: Product, color?: string) => void;
  onAddToCart: (p: Product) => void;
}> = ({ product, itemProgress, isOutOfStock, discount = 0, settings = null, onProductClick, onAddToCart }) => {
  const [selectedColor, setSelectedColor] = useState<string | undefined>(undefined);
  const colors = visibleStockColors(product, settings);
  const sizes = productSizesFor(product, settings);

  // The photos do the moving here, exactly as they do on the product page: every
  // photo of every colour in one list, walking through by itself while nobody
  // is touching the card, with arrows outside the photo to step through them.
  const shots = useMemo<Shot[]>(() => productShots(product, colors), [product, colors]);
  // The shop reveals the colours of every product by itself, the moment the shop
  // is open. Scrolling, hovering or resting the mouse on a card must not be
  // needed, and must not stop it.
  const photoCycle = usePhotoCycle(shots.length, { auto: true, pauseOnHover: false });
  const photoIndex = photoCycle.index;
  const shot = shots[photoIndex] || shots[0];
  usePreloadImages(useMemo(() => shots.map(s => s.url), [shots]));

  const colorRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (shot?.color) setSelectedColor(shot.color);
  }, [shot?.url]);

  useEffect(() => {
    if (!selectedColor) return;
    const at = colors.indexOf(selectedColor);
    if (at >= 0) revealChip(colorRowRef.current, at);
  }, [selectedColor, colors.length]);

  const handleColor = (color: string) => {
    const at = shots.findIndex(s => s.color === color);
    if (at >= 0) photoCycle.goTo(at);
    setSelectedColor(color);
  };

  return (
  <div
    className={`group relative flex flex-col cursor-pointer ${isOutOfStock ? 'opacity-80' : ''}`}
    style={{
      opacity: itemProgress,
      transform: `translateY(${(1 - itemProgress) * 60}px)`,
      transition: 'opacity 0.8s ease-out, transform 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
      willChange: 'opacity, transform'
    }}
    onClick={() => onProductClick(product, selectedColor)}
  >
    <div className="relative" {...photoCycle.bind}>
    <div className="relative w-full aspect-[3/4] overflow-hidden bg-zinc-900 border border-zinc-800 group-hover:border-amber-500/30 transition-all duration-700">
      <img
        key={shot?.url}
        src={shot?.url || product.image}
        alt={product.name}
        className={`w-full h-full object-cover animate-in fade-in ${photoCycle.calm ? 'duration-0' : 'duration-300'} group-hover:scale-105 ${isOutOfStock ? 'contrast-[0.8]' : ''}`}
      />

      {photoCycle.enabled && (
        <span className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-full bg-black/75 border border-white/10 text-[9px] font-black uppercase tracking-widest text-white/80">
          {shot?.label || `${photoIndex + 1} / ${shots.length}`}
        </span>
      )}

      {product.is_on_sale && (
        <div className="absolute top-2 left-2 sm:top-4 sm:left-4 z-10 flex flex-col gap-1.5">
          <span className="px-3 py-1 bg-red-600 text-white text-[10px] font-black uppercase tracking-widest rounded shadow-xl border border-red-400/30">
            Sale
          </span>
          {discount > 0 && (
            <span className="px-3 py-1 bg-black/70 backdrop-blur-sm text-amber-400 text-[10px] font-black uppercase tracking-widest rounded shadow-xl border border-amber-500/30">
              -{discount}%
            </span>
          )}
        </div>
      )}

      {product.category === 'New Arrivals' && !product.is_on_sale && (
        <div className="absolute top-2 left-2 sm:top-4 sm:left-4 z-10 flex flex-col gap-1.5">
          <span className="px-3 py-1 bg-white/95 text-black text-[10px] font-black uppercase tracking-widest rounded shadow-xl border border-amber-300/70">
            ✦ New
          </span>
        </div>
      )}

      {isOutOfStock && (
        <div className="absolute top-2 right-2 sm:top-4 sm:right-4 z-10 px-3 py-1 bg-red-600/90 text-white text-[10px] font-black uppercase tracking-widest rounded shadow-xl">
          Sold Out
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      <div className="absolute bottom-0 left-0 w-full p-6 translate-y-full group-hover:translate-y-0 transition-transform duration-500 ease-out flex items-center justify-between border-t border-white/10 bg-black/40 backdrop-blur-md">
        <button
          disabled={isOutOfStock}
          className={`text-xs font-bold uppercase tracking-widest flex items-center gap-2 transition-colors ${isOutOfStock
            ? 'text-zinc-500 cursor-not-allowed'
            : 'text-white hover:text-amber-500'
            }`}
          onClick={(e) => {
            e.stopPropagation();
            if (!isOutOfStock) {
              if (sizes.length > 0) {
                onProductClick(product, selectedColor);
              } else {
                onAddToCart(product);
              }
            }
          }}
        >
          <Plus className="w-4 h-4" />
          {isOutOfStock
            ? 'OUT OF STOCK'
            : (sizes.length > 0 ? 'SELECT SIZE' : 'ADD TO CART')}
        </button>
        <Eye className="w-4 h-4 text-zinc-400" />
      </div>
    </div>

    {/* Arrows outside the photo, on every product, always on screen, so any
        photo can be reached without opening the product. */}
    {photoCycle.enabled && (
      <>
        <button
          onClick={(e) => { e.stopPropagation(); photoCycle.step(-1); }}
          aria-label="Previous photo"
          className="absolute left-1 sm:-left-2.5 top-1/2 -translate-y-1/2 z-20 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 backdrop-blur-md border border-white/25 text-white/90 hover:bg-white/25 hover:border-amber-400/60 hover:text-amber-400 hover:scale-110 transition-all flex items-center justify-center"
        >
          <ChevronLeft size={15} />
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); photoCycle.step(1); }}
          aria-label="Next photo"
          className="absolute right-1 sm:-right-2.5 top-1/2 -translate-y-1/2 z-20 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 backdrop-blur-md border border-white/25 text-white/90 hover:bg-white/25 hover:border-amber-400/60 hover:text-amber-400 hover:scale-110 transition-all flex items-center justify-center"
        >
          <ChevronRight size={15} />
        </button>
      </>
    )}
    </div>
    <div className="pt-3 sm:pt-6 flex justify-between items-start text-left">
        <div className="flex-1 pr-1 sm:pr-4">
        <AncientMark product={product} />
        <h3 className="text-sm sm:text-lg font-bold text-white font-display tracking-wide group-hover:text-amber-500 transition-colors duration-300">
          {product.name}
        </h3>
        {product.low_stock_threshold && product.low_stock_threshold > 0 && (
          <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-red-500">
            <Zap size={11} className="fill-red-500" />
            Only {product.low_stock_threshold} left
          </p>
        )}
{colors && colors.length > 0 && (
          <div
            ref={colorRowRef}
            className="mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto"
            style={{ scrollbarWidth: 'none' }}
          >
            {colors.map((color, colorIndex) => {
              const qty = colorStockFor(product, settings, color);
              const soldOut = qty <= 0;
              return (
                <button
                  key={color}
                  data-color-index={colorIndex}
                  title={soldOut ? `${color} (sold out)` : `${color} (${qty} in stock)`}
                  onClick={(e) => { e.stopPropagation(); if (!soldOut) handleColor(color); }}
                  disabled={soldOut}
                  className={`flex shrink-0 items-center gap-1.5 pl-0.5 pr-2 py-0.5 rounded-full border transition-all duration-300 ${selectedColor === color ? 'border-amber-500' : 'border-zinc-800'} ${soldOut ? 'opacity-30 grayscale cursor-not-allowed' : 'hover:scale-105'}`}
                >
                  <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: resolveColor(color), boxShadow: `0 0 8px ${resolveColor(color)}66` }}></span>
                  {qty > 0 && (
                    <span className="text-[9px] font-black text-zinc-400 tracking-wider">{qty}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {sizes.length > 0 && (
          <div className="mt-2 hidden flex-wrap gap-1.5 sm:flex">
            {sizes.map(size => (
              <span key={size} className="text-[9px] font-bold uppercase tracking-wider border rounded px-1.5 py-0.5 transition-colors duration-300 text-zinc-500 border-zinc-800 group-hover:border-amber-500/30 group-hover:text-amber-500/70">
                {size}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col items-end border-b border-zinc-800 pb-1 group-hover:border-amber-500/50 transition-colors duration-300">
        {isSaleActive(product) ? (
          <>
            <span className="text-sm sm:text-base font-mono text-amber-500 font-bold">
              EGP {product.sale_price!.toFixed(2)}
            </span>
            <span className="text-[10px] font-mono text-zinc-500 line-through">
              EGP {product.price.toFixed(2)}
            </span>
          </>
        ) : (
          <span className="text-sm sm:text-base font-mono text-zinc-300 group-hover:text-amber-500 transition-colors duration-300">
            EGP {product.price ? product.price.toFixed(2) : '0.00'}
          </span>
        )}
      </div>
    </div>
  </div>
);
};

export default StoreFront;
