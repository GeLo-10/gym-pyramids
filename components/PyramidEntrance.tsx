import React, { useState, useRef, useEffect } from 'react';

interface PyramidEntranceProps {
  onEnter: () => void;
}

const PyramidEntrance: React.FC<PyramidEntranceProps> = ({ onEnter }) => {
  const [isLit, setIsLit] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [showContent, setShowContent] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  const playAwakeningSound = () => {
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContext();
      const t = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(40, t);
      osc.frequency.exponentialRampToValueAtTime(120, t + 1.5);

      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.3, t + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 1.5);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.5);
    } catch (e) { }
  };

  const handleStart = () => {
    if (isLit) return;
    setIsLit(true);
    playAwakeningSound();
    setTimeout(() => {
      setIsOpen(true);
      // Fade out the entire entrance overlay after the split animation
      setTimeout(() => setShowContent(true), 4000);
      setTimeout(() => onEnter(), 5500);
    }, 1800);
  };

  useEffect(() => {
    const handleScroll = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) > 20 && !isLit) handleStart();
    };
    window.addEventListener('wheel', handleScroll);
    return () => window.removeEventListener('wheel', handleScroll);
  }, [isLit]);

  useEffect(() => {
    const timer = setTimeout(() => handleStart(), 1800);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`fixed inset-0 z-[200] flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-[1500ms] ${showContent ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
      {/* Background Ambience */}
      <div className={`absolute inset-0 bg-[radial-gradient(circle_at_center,_rgba(245,158,11,0.15)_0%,_transparent_70%)] transition-opacity duration-[2000ms] ease-in-out ${isLit ? 'opacity-100' : 'opacity-0'}`}></div>

      <div className="flex flex-col items-center gap-16 relative z-10 scale-90 md:scale-100 transition-all duration-1000">

        {/* ANCIENT BLACK BARBELL ENTRANCE */}
        <div className="relative w-[300px] h-[300px] md:w-[450px] md:h-[450px] cursor-pointer group flex items-center justify-center transition-transform duration-700" onClick={handleStart}>

          {/* EXACT GOLDEN FLARE RECREATION */}
          <div className={`absolute inset-0 z-0 flex items-center justify-center transition-all duration-[2000ms] ${isLit ? 'opacity-100 scale-110' : 'opacity-0 scale-90'}`}>
            <svg viewBox="0 0 1000 1000" className="absolute w-[250%] h-[250%] max-w-none text-amber-500 overflow-visible">
              <defs>
                <filter id="smoky-base">
                  <feGaussianBlur stdDeviation="30" result="blur" />
                  <feColorMatrix type="matrix" values="0 0 0 0 0.96  0 0 0 0 0.62  0 0 0 0 0.04  0 0 0 0.4 0" />
                </filter>
                <linearGradient id="beamGradient" x1="0%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M500,300 L950,900 L50,900 Z" fill="black" filter="url(#smoky-base)" opacity="0.8" />
              <g stroke="url(#beamGradient)" strokeWidth="1.5">
                <line x1="500" y1="900" x2="500" y2="100" />
                <line x1="440" y1="900" x2="440" y2="300" />
                <line x1="560" y1="900" x2="560" y2="300" />
                <line x1="680" y1="900" x2="680" y2="200" />
                <line x1="320" y1="900" x2="320" y2="200" />
              </g>
            </svg>
          </div>

          <div className="relative z-10 w-full h-full overflow-visible flex items-center justify-center">

            {/* BRAND TITLE - Inside the logo split */}
            {isOpen && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 z-0 pointer-events-none scale-75 md:scale-100">
                <h1 className="font-brand text-Gold text-6xl md:text-[10rem] mb-4 tracking-tighter animate-emerge leading-none">
                  GYM PYRAMIDS
                </h1>
                <p className="font-display text-amber-500/60 text-xs md:text-xl tracking-[0.5em] uppercase animate-slow-fade delay-2300 whitespace-nowrap opacity-0">
                  Legacy of Strength
                </p>
              </div>
            )}

            {/* Top Half of Ancient Black stone Logo */}
            <div
              className={`absolute inset-0 transition-all duration-[3000ms] cubic-bezier(0.16, 1, 0.3, 1) ${isOpen ? '-translate-y-[150%] opacity-0' : 'translate-y-0'}`}
              style={{
                clipPath: 'polygon(0 0, 100% 0, 100% 55%, 85% 50%, 70% 55%, 50% 45%, 30% 55%, 15% 50%, 0 55%)',
                filter: isLit ? 'brightness(1.5)' : 'brightness(0.3)'
              }}
            >
              <LogoElements isLit={isLit} />
            </div>

            {/* Bottom Half of Ancient Black stone Logo */}
            <div
              className={`absolute inset-0 transition-all duration-[3000ms] cubic-bezier(0.16, 1, 0.3, 1) ${isOpen ? 'translate-y-[150%] opacity-0' : 'translate-y-0'}`}
              style={{
                clipPath: 'polygon(0 55%, 15% 50%, 30% 55%, 50% 45%, 70% 55%, 85% 50%, 100% 55%, 100% 100%, 0 100%)',
                filter: isLit ? 'brightness(1.5)' : 'brightness(0.3)'
              }}
            >
              <LogoElements isLit={isLit} />
            </div>
          </div>

          {/* Awakening Glow Overlay */}
          <div className={`absolute z-0 w-full h-full bg-amber-500/10 blur-3xl rounded-full transition-opacity duration-[1500ms] ${isLit && !isOpen ? 'opacity-100' : 'opacity-0'}`}></div>
        </div>

        {/* Minimal Interaction Prompt */}
        {!isLit && (
          <div className="flex flex-col items-center gap-6 animate-in absolute bottom-5 md:bottom-10 pointer-events-none z-20">
            <p className="font-display text-amber-500 text-[9px] md:text-sm tracking-[0.8em] uppercase whitespace-nowrap animate-pulse-gold font-bold">
              ASCEND TO THE WORLD OF STRENGTH
            </p>
            <div className="w-[1.5px] h-12 bg-gradient-to-b from-amber-500 via-amber-500/50 to-transparent animate-indicator"></div>
          </div>
        )}
      </div>

      {isOpen && (
        <div className="absolute inset-0 bg-white/10 animate-flash pointer-events-none z-30"></div>
      )}

      <style>{`
        .text-Gold {
          background: linear-gradient(to bottom, #fff 0%, #fde68a 30%, #f59e0b 60%, #92400e 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        @keyframes pulse-gold {
          0%, 100% { opacity: 0.6; transform: scale(1); text-shadow: 0 0 10px rgba(245, 158, 11, 0.4); }
          50% { opacity: 1; transform: scale(1.05); text-shadow: 0 0 30px rgba(245, 158, 11, 0.8); }
        }
        @keyframes indicator-slide {
          0% { transform: translateY(-20px); opacity: 0; }
          50% { opacity: 1; height: 80px; }
          100% { transform: translateY(20px); opacity: 0; }
        }
        .animate-pulse-gold { animation: pulse-gold 3s ease-in-out infinite; }
        .animate-indicator { animation: indicator-slide 2.5s ease-in-out infinite; }
        @keyframes zoom-in-emerge { 
          0% { transform: scale(0.5); filter: blur(20px); opacity: 0; letter-spacing: -0.5em; } 
          100% { transform: scale(1); filter: blur(0); opacity: 1; letter-spacing: normal; } 
        }
        @keyframes flash {
          0% { opacity: 0; }
          10% { opacity: 1; }
          100% { opacity: 0; }
        }
        .animate-flash { animation: flash 1s ease-out forwards; }
        .animate-emerge { animation: zoom-in-emerge 2s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
        .animate-in { animation: fade-in 1.5s ease-out forwards; }
        .animate-slow-fade { animation: fade-in 3s ease-in-out forwards; }
        @keyframes fade-in { from { opacity: 0; } to { opacity: 1; } }
        .delay-1000 { animation-delay: 1000ms; }
        .delay-2300 { animation-delay: 2300ms; }
        .delay-2500 { animation-delay: 2500ms; }
        .delay-3500 { animation-delay: 3500ms; }
      `}</style>
    </div>
  );
};

const LogoElements = ({ isLit }: { isLit: boolean }) => (
  <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
    <defs>
      <linearGradient id="obsidian" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#0a0a0a" />
        <stop offset="50%" stopColor="#1a1a1a" />
        <stop offset="100%" stopColor="#0a0a0a" />
      </linearGradient>
    </defs>

    {/* Barbell Structure - Obsidian Stone */}
    <g fill="url(#obsidian)" stroke="#000" strokeWidth="0.5">
      <rect x="10" y="96" width="180" height="8" rx="1" />
      <rect x="15" y="88" width="6" height="24" rx="1" />
      <rect x="24" y="80" width="8" height="40" rx="1" />
      <rect x="35" y="70" width="10" height="60" rx="1" />
      <rect x="179" y="88" width="6" height="24" rx="1" />
      <rect x="168" y="80" width="8" height="40" rx="1" />
      <rect x="155" y="70" width="10" height="60" rx="1" />
      <path d="M100 20 L145 85 H55 L100 20 Z" />
      <path d="M55 115 L75 115 L100 145 L125 115 L145 115 L100 165 Z" />
    </g>

    {/* Golden Etched Hieroglyphics */}
    <g stroke="#f59e0b" strokeWidth="0.5" fill="none" className="transition-all duration-1000" style={{ opacity: isLit ? 1 : 0.2 }}>
      {/* Pyramid Hieroglyphs */}
      <path d="M90 45 h20 M95 52 h10 M92 59 h16" />
      <path d="M85 75 l5 -5 m5 5 l5 -5 m5 5 l5 -5" />
      {/* Left Plate Hieroglyphs */}
      <path d="M28 85 v30 M31 88 v24" />
      <path d="M39 75 v50 M42 78 v44" />
      {/* Right Plate Hieroglyphs */}
      <path d="M168 85 v30 M171 88 v24" />
      <path d="M158 75 v50 M161 78 v44" />
      {/* Bottom Hieroglyphs */}
      <path d="M80 135 h40 M85 142 h30 M90 149 h20" />
    </g>

    <circle cx="100" cy="100" r="15" fill="#000" stroke="#f59e0b" strokeWidth="2.5" />
    <circle cx="100" cy="100" r="7" fill="#f59e0b" className={isLit ? 'animate-pulse' : ''} />
  </svg>
);

export default PyramidEntrance;
