import React from 'react';

const PharaonicBackground: React.FC = () => {
  // CSS for slow floating and rotating animations
  // INCREASED OPACITY values in keyframes for better visibility
  const styles = `
    @keyframes floatUp {
      0% { transform: translateY(0) rotate(0deg); opacity: 0.15; }
      50% { transform: translateY(-30px) rotate(8deg); opacity: 0.4; }
      100% { transform: translateY(0) rotate(0deg); opacity: 0.15; }
    }
    @keyframes floatDown {
      0% { transform: translateY(0) rotate(0deg); opacity: 0.15; }
      50% { transform: translateY(30px) rotate(-8deg); opacity: 0.4; }
      100% { transform: translateY(0) rotate(0deg); opacity: 0.15; }
    }
    @keyframes goldDust {
      0% { transform: translateY(0); opacity: 0; }
      50% { opacity: 0.8; }
      100% { transform: translateY(-100vh); opacity: 0; }
    }
    @keyframes lightRay {
      0% { transform: rotate(-25deg) translateX(-10%); opacity: 0; }
      50% { opacity: 0.15; }
      100% { transform: rotate(-25deg) translateX(10%); opacity: 0; }
    }
    @keyframes pulseGlow {
      0%, 100% { opacity: 0.2; transform: scale(1); }
      50% { opacity: 0.4; transform: scale(1.1); }
    }
    @keyframes thinBeam {
      0%, 100% { opacity: 0; transform: translateX(0); }
      50% { opacity: 0.3; transform: translateX(20px); }
    }
    @keyframes floatDrop {
      0%, 100% { transform: translateY(0); opacity: 1; }
      50% { transform: translateY(-30px); opacity: 0.6; }
    }
    .animate-float-drop {
      animation: floatDrop 8s ease-in-out infinite;
    }
    .thin-beam {
      animation: thinBeam 10s ease-in-out infinite;
      filter: blur(15px);
    }
    .light-ray { 
      animation: lightRay 12s ease-in-out infinite; 
      filter: blur(60px);
    }
    .pulse-glow {
      animation: pulseGlow 8s ease-in-out infinite;
      filter: blur(100px);
    }
    .symbol-float-1 { animation: floatUp 18s ease-in-out infinite; }
    .symbol-float-2 { animation: floatDown 22s ease-in-out infinite; }
    .symbol-float-3 { animation: floatUp 25s ease-in-out infinite reverse; }
    .gold-dust { animation: goldDust 20s linear infinite; }
    .thin-beam-1 { animation-delay: 0s; }
    .thin-beam-2 { animation-delay: -3s; }
    .thin-beam-3 { animation-delay: -6s; }
  `;

  // SVG Paths for Symbols
  const EyeOfHorus = () => (
    <svg viewBox="0 0 100 100" fill="currentColor">
      <path d="M10,50 Q50,10 90,50 Q50,80 10,50 M50,50 A10,10 0 1,1 50,51 M10,50 L5,45 M90,50 L95,55 M50,80 L50,95 M50,80 L60,90" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  );

  const Ankh = () => (
    <svg viewBox="0 0 100 100" fill="currentColor">
      <path d="M50,10 Q70,10 70,30 Q70,50 50,50 Q30,50 30,30 Q30,10 50,10 Z M50,50 L50,95 M30,60 L70,60" stroke="currentColor" strokeWidth="2.5" fill="none" />
    </svg>
  );

  const PyramidIcon = () => (
    <svg viewBox="0 0 100 100" fill="currentColor">
      <path d="M50,10 L90,80 H10 Z" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M50,10 L50,80" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10,80 L50,60 L90,80" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
    </svg>
  );

  const Scarab = () => (
    <svg viewBox="0 0 100 100" fill="currentColor">
      <ellipse cx="50" cy="50" rx="20" ry="30" stroke="currentColor" strokeWidth="2" fill="none" />
      <path d="M30,50 L10,30 M70,50 L90,30 M30,60 L10,70 M70,60 L90,70" stroke="currentColor" strokeWidth="2" />
      <line x1="50" y1="20" x2="50" y2="80" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );

  return (
    <div className="fixed inset-0 z-0 pointer-events-none bg-[#050505] overflow-hidden">
      <style>{styles}</style>

      {/* 1. Base Gradient */}
      <div className="absolute inset-0 bg-radial-gradient from-transparent via-zinc-950/80 to-zinc-950" style={{ background: 'radial-gradient(circle at 50% 30%, #1a1a1a 0%, #000000 100%)' }}></div>

      {/* 1.5. Animated Golden Light Beams (God Rays) & CELESTIAL CROSS FLARE */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* CELESTIAL ANCIENT RAY (Refined Light with Soft Edges) */}
        <div className="absolute top-[60%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[1200px] flex items-center justify-center opacity-40 scale-125">
          <svg viewBox="0 0 1000 1000" className="w-full h-full text-amber-500 overflow-visible">
            <defs>
              <linearGradient id="verticalBeam" x1="50%" y1="0%" x2="50%" y2="100%">
                <stop offset="0%" stopColor="#d97706" stopOpacity="0" />
                <stop offset="50%" stopColor="#f59e0b" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#d97706" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Long Vertical Ancient Ray (29px Amber-Orange Pillar - Softened) */}
            <rect x="485.5" y="0" width="29" height="1000" fill="url(#verticalBeam)" className="animate-pulse" style={{ animationDuration: '5s' }} filter="blur(10px)" />
            <rect x="480" y="50" width="40" height="900" fill="url(#verticalBeam)" opacity="0.4" filter="blur(20px)" />
            <rect x="470" y="200" width="60" height="600" fill="url(#verticalBeam)" opacity="0.2" filter="blur(50px)" />

            {/* Ray Drops (Floating up and down) */}
            {[...Array(50)].map((_, i) => (
              <circle
                key={i}
                cx={500 + (Math.random() - 0.5) * 30}
                cy={100 + Math.random() * 800}
                r={Math.random() * 1.5}
                fill="#f59e0b"
                className="animate-float-drop animate-pulse"
                style={{
                  animationDelay: `${Math.random() * -10}s`,
                  animationDuration: `${5 + Math.random() * 5}s`
                }}
              />
            ))}
          </svg>
        </div>

        {/* Central Pulse (Existing Glow) */}
        <div className="absolute top-[30%] left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-amber-500/5 rounded-full pulse-glow"></div>

        {/* Slanted Beams */}
        <div className="absolute top-[-20%] left-[10%] w-[150px] h-[150%] bg-gradient-to-b from-transparent via-amber-500/10 to-transparent rotate-[-25deg] light-ray" style={{ animationDelay: '0s' }}></div>
        <div className="absolute top-[-20%] left-[40%] w-[100px] h-[150%] bg-gradient-to-b from-transparent via-amber-400/5 to-transparent rotate-[-25deg] light-ray" style={{ animationDelay: '-4s' }}></div>
        <div className="absolute top-[-20%] left-[70%] w-[200px] h-[150%] bg-gradient-to-b from-transparent via-amber-600/10 to-transparent rotate-[-25deg] light-ray" style={{ animationDelay: '-8s' }}></div>

        {/* Thin Vertical Beams */}
        <div className="absolute top-0 left-[25%] w-[1px] h-full bg-gradient-to-b from-transparent via-amber-400/20 to-transparent thin-beam thin-beam-1"></div>
        <div className="absolute top-0 left-[55%] w-[1px] h-full bg-gradient-to-b from-transparent via-amber-300/15 to-transparent thin-beam thin-beam-2"></div>
        <div className="absolute top-0 left-[85%] w-[1px] h-full bg-gradient-to-b from-transparent via-amber-500/10 to-transparent thin-beam thin-beam-3"></div>
      </div>

      {/* 2. Golden Symbols Layer - SCALED UP & CLEARER COLORS */}

      {/* Top Left - Eye of Horus (Large) */}
      <div className="absolute top-[5%] -left-[5%] w-[400px] h-[400px] text-amber-500/10 symbol-float-1">
        <EyeOfHorus />
      </div>

      {/* Top Right - Ankh (Large) */}
      <div className="absolute top-[0%] -right-[5%] w-[500px] h-[500px] text-yellow-500/10 symbol-float-2">
        <Ankh />
      </div>

      {/* Middle Left - Scarab */}
      <div className="absolute top-[40%] left-[5%] w-[300px] h-[300px] text-yellow-400/5 symbol-float-3">
        <Scarab />
      </div>

      {/* Middle Right - Pyramid */}
      <div className="absolute top-[35%] right-[10%] w-[350px] h-[350px] text-amber-600/5 symbol-float-1">
        <PyramidIcon />
      </div>

      {/* Bottom Left - Pyramid (Extra Large) */}
      <div className="absolute -bottom-[10%] -left-[10%] w-[600px] h-[600px] text-amber-600/5 symbol-float-2">
        <PyramidIcon />
      </div>

      {/* Bottom Right - Eye of Horus */}
      <div className="absolute bottom-[5%] right-[5%] w-[400px] h-[400px] text-amber-500/10 symbol-float-3">
        <EyeOfHorus />
      </div>

      {/* Center Background - Giant Ankh Outline */}
      <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] text-amber-500/5 opacity-10 pointer-events-none rotate-12">
        <Ankh />
      </div>

      {/* 3. Gold Dust Particles */}
      {[...Array(15)].map((_, i) => (
        <div
          key={i}
          className="absolute rounded-full bg-amber-400 gold-dust"
          style={{
            width: Math.random() * 2 + 'px',
            height: Math.random() * 2 + 'px',
            left: Math.random() * 100 + '%',
            top: Math.random() * 100 + '%',
            animationDelay: Math.random() * 5 + 's',
            animationDuration: Math.random() * 10 + 15 + 's',
            opacity: 0
          }}
        ></div>
      ))}

      {/* 4. Vignette Overlay - Slightly lighter to show symbols better */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/80"></div>
    </div>
  );
};

export default PharaonicBackground;
