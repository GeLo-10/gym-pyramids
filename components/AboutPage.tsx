import React from 'react';

const AboutPage: React.FC = () => {
  return (
    <div className="min-h-screen pt-32 pb-24 px-6 animate-in fade-in duration-700">
      <div className="max-w-4xl mx-auto text-center">

        <h1 className="text-5xl md:text-7xl font-display font-black text-white mb-8 tracking-tighter">
          THE APEX LIFESTYLE
        </h1>

        <div className="w-24 h-1 bg-gradient-to-r from-transparent via-amber-500 to-transparent mx-auto mb-12"></div>

        <div className="space-y-8 text-lg md:text-xl text-zinc-300 leading-relaxed font-light">
          <p>
            <strong className="text-white">GYMPYRAMIDS</strong> is more than a supplement brand. It's a sanctuary for those who refuse to be average. We draw inspiration from the timeless strength of ancient monoliths to build the bodies of tomorrow.
          </p>
          <p>
            Our formulations are engineered with clinical precision and zero compromises. Whether you're breaking personal records or embarking on a total transformation, our armor is built to support your ascent.
          </p>
          <p>
            Join the ranks of the modern-day titans. This is not just fitness; this is destiny.
          </p>
        </div>

        <div className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-zinc-900/50 p-8 border border-zinc-800 hover:border-amber-500/50 transition-colors group text-left">
            <h3 className="text-2xl font-display text-white mb-4 group-hover:text-amber-500 transition-colors">Our Vision</h3>
            <p className="text-zinc-500 text-sm leading-relaxed">To become the global standard for performance and aesthetic excellence.</p>
          </div>
          <div className="bg-zinc-900/50 p-8 border border-zinc-800 hover:border-amber-500/50 transition-colors group text-left">
            <h3 className="text-2xl font-display text-white mb-4 group-hover:text-amber-500 transition-colors">The Craft</h3>
            <p className="text-zinc-500 text-sm leading-relaxed">Sourcing the rarest, most potent ingredients to ensure your goals are met.</p>
          </div>
          <div className="bg-zinc-900/50 p-8 border border-zinc-800 hover:border-amber-500/50 transition-colors group text-left">
            <h3 className="text-2xl font-display text-white mb-4 group-hover:text-amber-500 transition-colors">Legacy</h3>
            <p className="text-zinc-500 text-sm leading-relaxed">Built on a foundation of trust, transparency, and raw power.</p>
          </div>
        </div>

      </div>
    </div>
  );
};

export default AboutPage;