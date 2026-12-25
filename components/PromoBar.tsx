import React from 'react';
import { PromoBarSettings } from '../types';

interface PromoBarProps {
    settings: PromoBarSettings;
}

const PromoBar: React.FC<PromoBarProps> = ({ settings }) => {
    if (!settings.is_enabled) return null;

    const speed = Number.isFinite(settings.scroll_speed) && (settings.scroll_speed || 0) > 0 ? settings.scroll_speed : 15;
    const showTicker = settings.scroll_enabled !== false;
    const message = settings.message_text || '';

    return (
        <div
            className="w-full relative z-[100] overflow-hidden border-b border-black/10"
            style={{
                backgroundColor: settings.background_color,
                color: settings.text_color
            }}
        >
            <div className={`flex whitespace-nowrap py-1.5 md:py-2 select-none ${showTicker ? '' : 'justify-center'}`}>
                {showTicker ? (
                    <div
                        className="flex animate-marquee"
                        style={{
                            animationDuration: `${100 / speed}s`,
                            animationIterationCount: 'infinite',
                            animationTimingFunction: 'linear'
                        }}
                    >
                        {[...Array(10)].map((_, i) => (
                            <div key={i} className="flex items-center gap-8 md:gap-12 px-4 md:px-6">
                                <span className="text-[10px] md:text-xs font-black uppercase tracking-[0.2em] whitespace-nowrap">
                                    {message}
                                </span>
                                {settings.discount_code && (
                                    <span className="px-2 py-0.5 bg-black/10 rounded font-mono text-[9px] md:text-[10px] font-black border border-black/5">
                                        {settings.discount_code}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="flex items-center gap-8 md:gap-12 px-4 md:px-6">
                        <span className="text-[10px] md:text-xs font-black uppercase tracking-[0.2em] whitespace-nowrap">
                            {message}
                        </span>
                        {settings.discount_code && (
                            <span className="px-2 py-0.5 bg-black/10 rounded font-mono text-[9px] md:text-[10px] font-black border border-black/5">
                                {settings.discount_code}
                            </span>
                        )}
                    </div>
                )}
            </div>

            <style>{`
                @keyframes marquee {
                    0% { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                }
                .animate-marquee {
                    animation: marquee linear infinite;
                }
            `}</style>
        </div>
    );
};

export default PromoBar;
