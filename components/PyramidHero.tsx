import React, { useEffect, useState, useRef } from 'react';
import { ChevronDown } from 'lucide-react';

interface PyramidHeroProps {
  onExplore: () => void;
}

const PyramidHero: React.FC<PyramidHeroProps> = ({ onExplore }) => {
  const [scrollProgress, setScrollProgress] = useState(0);


  useEffect(() => {
    let requestId: number;
    const handleScroll = () => {
      requestId = requestAnimationFrame(() => {
        const scrollY = window.scrollY;
        const windowHeight = window.innerHeight;

        // --- SMOOTHNESS ADJUSTMENT ---
        const progress = Math.min(Math.max(scrollY / (windowHeight * 0.9), 0), 1);
        setScrollProgress(progress);
      });
    };

    window.addEventListener('scroll', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      cancelAnimationFrame(requestId);
    };
  }, []);

  // Animation Calculation
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const splitDistance = scrollProgress * (isMobile ? 350 : 800);
  const opacity = Math.max(0, 1 - scrollProgress * 2.5);
  const scale = 1 + scrollProgress * 0.15;

  // --- LOGO SVG ---
  const GymPyramidLogo = () => (
    <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.4)]">
      <defs>
        <linearGradient id="metallic" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f4f4f5" />
          <stop offset="50%" stopColor="#a1a1aa" />
          <stop offset="100%" stopColor="#f4f4f5" />
        </linearGradient>
      </defs>

      {/* NO BACKING MASK - CLEANER LOOK */}

      {/* VISIBLE METAL PARTS */}
      <rect x="10" y="96" width="180" height="8" fill="url(#metallic)" rx="1" />
      <rect x="15" y="88" width="6" height="24" fill="#52525b" rx="1" />
      <rect x="24" y="80" width="8" height="40" fill="url(#metallic)" rx="1" />
      <rect x="35" y="70" width="10" height="60" fill="#71717a" rx="1" />
      <rect x="179" y="88" width="6" height="24" fill="#52525b" rx="1" />
      <rect x="168" y="80" width="8" height="40" fill="url(#metallic)" rx="1" />
      <rect x="155" y="70" width="10" height="60" fill="#71717a" rx="1" />
      <path d="M100 20 L145 85 H55 L100 20 Z" fill="url(#metallic)" stroke="#09090b" strokeWidth="1" />
      <path d="M100 45 L120 75 H80 L100 45 Z" fill="#09090b" opacity="0.3" />
      <path d="M55 115 L75 115 L100 145 L125 115 L145 115 L100 165 Z" fill="url(#metallic)" stroke="#09090b" strokeWidth="1" />
      <path d="M75 115 L100 135 L125 115" fill="none" stroke="#09090b" strokeWidth="2" opacity="0.5" />
      <circle cx="100" cy="100" r="14" fill="#18181b" stroke="url(#metallic)" strokeWidth="4" />
      <circle cx="100" cy="100" r="6" fill="url(#metallic)" />
    </svg>
  );

  return (
    <div
      className="relative h-[180vh] w-full overflow-hidden flex flex-col items-center justify-start"
      style={{ zIndex: 10 }}
    >
      <div className="sticky top-0 flex flex-col items-center justify-center w-full h-screen pointer-events-none">



        {/* SPLIT ANIMATION CONTAINER */}
        <div
          className="relative flex items-center justify-center z-10 mt-8 transition-transform duration-500"
          style={{
            width: window.innerWidth < 768 ? 280 : 400,
            height: window.innerWidth < 768 ? 280 : 400,
            transform: `scale(${scale})`,
            transition: 'transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
            willChange: 'transform'
          }}
        >
          {/* SCROLL-REVEAL TEXT - INSIDE THE PYRAMID (APPEARS WHEN IT OPENS) */}
          <div
            className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none"
            style={{
              opacity: Math.min(1, Math.max(0, (scrollProgress - 0.15) * 3.3)),
              transform: `translateY(${(1 - Math.min(1, (scrollProgress - 0.15) * 3.3)) * 14}px)`,
              transition: 'opacity 0.5s ease, transform 0.5s ease',
              willChange: 'opacity, transform'
            }}
          >
            <h2 className="text-3xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-200 to-zinc-600 tracking-[0.15em] uppercase font-display drop-shadow-2xl whitespace-nowrap">
              STAY STUNNED
            </h2>
          </div>
          {/* Left Half */}
          <div
            className="absolute top-0 left-0 h-full w-1/2 overflow-hidden will-change-transform"
            style={{
              transform: `translateX(-${splitDistance}px)`,
              transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div className="w-[200%] h-full relative left-0">
              <GymPyramidLogo />
            </div>
          </div>

          {/* Right Half */}
          <div
            className="absolute top-0 right-0 h-full w-1/2 overflow-hidden will-change-transform"
            style={{
              transform: `translateX(${splitDistance}px)`,
              transition: 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div className="w-[200%] h-full relative right-0 absolute" style={{ left: '-100%' }}>
              <GymPyramidLogo />
            </div>
          </div>
        </div>

        <div
          className="absolute bottom-12 flex flex-col items-center animate-bounce transition-opacity duration-300"
          style={{ opacity: Math.max(0, 1 - scrollProgress * 4) }}
        >
          <span className="text-[10px] tracking-[0.4em] text-zinc-500 uppercase mb-3">Initiate</span>
          <ChevronDown className="w-5 h-5 text-zinc-600" />
        </div>

      </div>
    </div>
  );
};

export default PyramidHero;