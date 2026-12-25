import React, { useState, useEffect } from 'react';
import { ShoppingCart, Menu, X, Lock } from 'lucide-react';

interface NavbarProps {
  brandName?: string;
  cartCount: number;
  onCartClick: () => void;
  onHomeClick: () => void;
  onAboutClick: () => void;
  onContactClick: () => void;
  onShopClick: (category?: string) => void;
  onBestSellersClick: () => void;
  onNewArrivalsClick: () => void;
  onSaleClick: () => void;
  onAdminClick?: () => void;
  onTrackOrderClick: () => void;
  isCustomerLoggedIn?: boolean;
  categories?: string[];
}

const Navbar: React.FC<NavbarProps> = ({
  brandName = 'GYMPYRAMIDS',
  cartCount,
  onCartClick,
  onHomeClick,
  onAboutClick,
  onContactClick,
  onShopClick,
  onBestSellersClick,
  onNewArrivalsClick,
  onSaleClick,
  onAdminClick,
  onTrackOrderClick,
  isCustomerLoggedIn = false,
  categories = []
}) => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      setIsScrolled(currentScrollY > 20);

      if (currentScrollY > lastScrollY && currentScrollY > 100) {
        setIsVisible(false);
      } else {
        setIsVisible(true);
      }

      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);

  const navLinks = [
    { label: 'Home', onClick: onHomeClick },
    { label: 'Shop', onClick: onShopClick },
    { label: 'About', onClick: onAboutClick },
    { label: 'Contact', onClick: onContactClick },
    { label: isCustomerLoggedIn ? 'My Account' : 'Login', onClick: onTrackOrderClick },
  ];

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-700 ${isVisible ? 'translate-y-0' : '-translate-y-full'
      } ${isScrolled ? 'bg-zinc-950/90 backdrop-blur-xl border-b border-white/5 py-4' : 'bg-transparent py-8'
      }`}>
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid grid-cols-3 items-center">
          {/* Left: Desktop Nav */}
          <div className="hidden md:flex items-center gap-10">
            <button
              onClick={onHomeClick}
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-zinc-400 hover:text-white hover:translate-y-[-1px] transition-all"
            >
              Home
            </button>
            <div className="relative group py-4">
              <button
                onClick={() => onShopClick()}
                className="text-[10px] uppercase tracking-[0.2em] font-bold text-zinc-400 group-hover:text-amber-500 hover:translate-y-[-1px] transition-all flex items-center gap-1"
              >
                Shop
              </button>

              {/* Dropdown Menu */}
              {categories.length > 0 && (
                <div className="absolute top-[80%] left-0 w-56 bg-black/95 backdrop-blur-3xl border border-zinc-900 rounded-2xl p-4 shadow-[0_20px_40px_-15px_rgba(0,0,0,1)] opacity-0 translate-y-6 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-500 ease-out z-50">
                  <div className="flex flex-col gap-3">
                    <button
                      onClick={() => onShopClick()}
                      className="text-[10px] uppercase tracking-widest font-black text-amber-500 text-left hover:text-amber-400 hover:translate-x-1 transition-all"
                    >
                      All Gear
                    </button>
                    <div className="h-px bg-zinc-900 w-full" />
                    {categories.map((cat, idx) => (
                      <button
                        key={idx}
                        onClick={() => onShopClick(cat)}
                        className="text-[10px] uppercase tracking-widest font-bold text-zinc-400 text-left hover:text-white hover:translate-x-1 transition-all"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={onBestSellersClick}
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-amber-500/90 hover:text-amber-400 hover:translate-y-[-1px] transition-all flex items-center gap-1"
            >
              <span>▲</span> Best Sellers
            </button>
            <button
              onClick={onNewArrivalsClick}
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-white/90 hover:text-white hover:translate-y-[-1px] transition-all flex items-center gap-1 relative"
            >
              <span className="text-amber-400">✦</span> New Arrivals
            </button>
            <button
              onClick={onSaleClick}
              className="text-[10px] uppercase tracking-[0.2em] font-bold text-red-400/90 hover:text-red-300 hover:translate-y-[-1px] transition-all"
            >
              Sale
            </button>
          </div>

          {/* Left: Mobile Menu Toggle */}
          <div className="md:hidden">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="text-white p-2 hover:bg-white/5 rounded-full transition-colors"
            >
              {isMobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>

          {/* Center: Celestial Logo */}
          <div className="flex flex-col items-center justify-center relative group">
            {/* Top Celestial Ray */}
            <div
              className="absolute -top-6 w-[110px] h-[1px] bg-amber-500/40 blur-[1px] shadow-[0_0_10px_rgba(245,158,11,0.5)] transition-all duration-700 group-hover:w-[130px] group-hover:bg-amber-400/60"
              style={{ width: '29mm' }}
            />

            <div
              className="font-brand font-black text-xl md:text-2xl tracking-[0.15em] cursor-pointer flex flex-col items-center gap-0 transition-all duration-500 group-hover:scale-105"
              onClick={onHomeClick}
            >
              <span className="text-amber-500 text-[10px] mb-1 opacity-60 group-hover:opacity-100 transition-all duration-700">▲</span>
              <span className="text-gold bg-clip-text text-transparent bg-gradient-to-b from-white via-zinc-200 to-zinc-500">{brandName.toUpperCase()}</span>
            </div>

            {/* Bottom Celestial Ray */}
            <div
              className="absolute -bottom-6 w-[110px] h-[1px] bg-amber-500/40 blur-[1px] shadow-[0_0_10px_rgba(245,158,11,0.5)] transition-all duration-700 group-hover:w-[130px] group-hover:bg-amber-400/60"
              style={{ width: '29mm' }}
            />
          </div>

          {/* Right: Actions */}
          <div className="flex items-center justify-end gap-2 md:gap-8">
            <div className="hidden md:flex items-center gap-10">
              {navLinks.slice(2).map((link) => (
                <button
                  key={link.label}
                  onClick={link.onClick}
                  className="text-[10px] uppercase tracking-[0.4em] font-bold text-zinc-400 hover:text-white hover:translate-y-[-1px] transition-all"
                >
                  {link.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4">
              {onAdminClick && (
                <button
                  onClick={onAdminClick}
                  className="p-2.5 text-zinc-500 hover:text-amber-500 hover:bg-amber-500/5 rounded-full transition-all group relative"
                >
                  <Lock size={18} />
                  <span className="absolute -bottom-10 left-1/2 -translate-x-1/2 bg-zinc-900 text-[8px] uppercase tracking-widest px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity border border-zinc-800 whitespace-nowrap">
                    Secure Access
                  </span>
                </button>
              )}

              <button
                onClick={onCartClick}
                className="relative p-2.5 bg-white/5 hover:bg-white/10 rounded-full transition-all group"
              >
                <ShoppingCart size={18} className="text-white group-hover:scale-110 transition-transform" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-amber-500 text-black text-[9px] font-black w-4 h-4 rounded-full flex items-center justify-center shadow-[0_0_10px_rgba(245,158,11,0.5)]">
                    {cartCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-zinc-950 border-b border-white/5 py-8 px-6 animate-in slide-in-from-top duration-500">
          <div className="flex flex-col gap-6 items-center">
            <button
              onClick={() => { onHomeClick(); setIsMobileMenuOpen(false); }}
              className="text-[11px] uppercase tracking-[0.5em] font-bold text-zinc-400 hover:text-white transition-colors"
            >
              Home
            </button>
            <div className="flex flex-col items-center gap-4 w-full">
              <button
                onClick={() => { onShopClick(); setIsMobileMenuOpen(false); }}
                className="text-[11px] uppercase tracking-[0.5em] font-black text-amber-500 hover:text-white transition-colors"
              >
                Shop All
              </button>
{categories.map(cat => (
              <button
                key={cat}
                onClick={() => { onShopClick(cat); setIsMobileMenuOpen(false); }}
                className="text-[9px] uppercase tracking-[0.4em] font-bold text-zinc-500 hover:text-white transition-colors"
              >
                - {cat} -
              </button>
            ))}
            <button
              onClick={() => { onBestSellersClick(); setIsMobileMenuOpen(false); }}
              className="text-[9px] uppercase tracking-[0.4em] font-bold text-amber-500/80 hover:text-amber-400 transition-colors"
            >
              - Best Sellers -
            </button>
            <button
              onClick={() => { onNewArrivalsClick(); setIsMobileMenuOpen(false); }}
              className="text-[9px] uppercase tracking-[0.4em] font-bold text-white/80 hover:text-white transition-colors"
            >
              - ✦ New Arrivals -
            </button>
            <button
              onClick={() => { onSaleClick(); setIsMobileMenuOpen(false); }}
              className="text-[9px] uppercase tracking-[0.4em] font-bold text-red-400/80 hover:text-red-300 transition-colors"
            >
              - Sale -
            </button>
          </div>
            {navLinks.slice(2).map((link) => (
              <button
                key={link.label}
                onClick={() => {
                  link.onClick();
                  setIsMobileMenuOpen(false);
                }}
                className="text-[11px] uppercase tracking-[0.5em] font-bold text-zinc-400 hover:text-white transition-colors"
              >
                {link.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;