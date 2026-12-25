import React, { useEffect, useState } from 'react';
import { Scroll, X } from 'lucide-react';

interface AncientToastProps {
    message: string;
    isVisible: boolean;
    onClose: () => void;
}

/** How long the message stays up. Long enough to read a name, short enough
 *  that it never feels like it is stuck on screen. */
const READ_MS = 1500;
/** The scroll rolling away again, matched to the CSS duration below. */
const ROLL_MS = 220;

const AncientToast: React.FC<AncientToastProps> = ({ message, isVisible, onClose }) => {
    const [isUnrolled, setIsUnrolled] = useState(false);

    const close = () => {
        setIsUnrolled(false);
        setTimeout(onClose, ROLL_MS);
    };

    useEffect(() => {
        if (isVisible) {
            const openTimer = setTimeout(() => setIsUnrolled(true), 60);
            const closeTimer = setTimeout(close, READ_MS);

            return () => {
                clearTimeout(openTimer);
                clearTimeout(closeTimer);
            };
        } else {
            setIsUnrolled(false);
        }
    }, [isVisible, onClose]);

    if (!isVisible) return null;

    return (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[100] perspective-[1200px] pointer-events-none">
            <div
                className="relative flex items-center justify-center filter drop-shadow-[0_25px_35px_rgba(0,0,0,0.6)] pointer-events-auto cursor-pointer"
                onClick={() => close()}
            >
                {/* Ancient Glow */}
                <div className={`absolute -inset-16 bg-amber-600/10 blur-[60px] rounded-full transition-all duration-300 ease-out ${isUnrolled ? 'opacity-100 scale-150' : 'opacity-0 scale-50'}`}></div>

                {/* Left Roller (Aged Wood/Gold) */}
                <div className={`
                    relative z-20 w-8 h-28 bg-gradient-to-r from-[#1a0f0a] via-[#3e2723] to-[#2b1810] rounded-l shadow-[8px_0_20px_rgba(0,0,0,0.6)] flex flex-col justify-between py-4 border-r border-[#1a0f0a]
                    transition-all duration-200 cubic-bezier(0.2, 0.8, 0.2, 1)
                    ${isUnrolled ? 'translate-x-[0px] rotate-y-[360deg]' : 'translate-x-[calc(50%+2px)] rotate-y-0'}
                `}>
                    <div className="w-full h-[1px] bg-white/5 mx-auto"></div>
                    {/* Decorative Caps */}
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5d4037] to-[#1a0f0a] border border-[#8d6e63]/30 absolute -top-4 -left-1 shadow-2xl flex items-center justify-center">
                        <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/20"></div>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#5d4037] to-[#1a0f0a] border border-[#8d6e63]/30 absolute -bottom-4 -left-1 shadow-2xl flex items-center justify-center">
                        <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/20"></div>
                    </div>
                    <div className="w-full h-[1px] bg-white/5 mx-auto"></div>
                </div>

                {/* Middle Content (The Parchment Scroll) */}
                <div
                    className={`
                        relative bg-[#f4e4bc] h-24 flex items-center justify-center overflow-hidden
                        transition-all duration-200 cubic-bezier(0.2, 0.8, 0.2, 1)
                        border-y-[4px] border-[#5d4037] box-border shadow-inner
                    `}
                    style={{
                        width: isUnrolled ? '480px' : '0px', // Wider for "full names"
                        opacity: isUnrolled ? 1 : 0
                    }}
                >
                    {/* High-Fidelity Paper Texture */}
                    <div className="absolute inset-0 opacity-50 bg-[url('https://www.transparenttextures.com/patterns/aged-paper.png')] mix-blend-multiply pointer-events-none"></div>
                    <div className="absolute inset-0 bg-gradient-to-r from-[#8d6e63]/20 via-transparent to-[#8d6e63]/20 pointer-events-none"></div>

                    {/* "Burned" Edges Effect */}
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-b from-black/10 text-transparent"></div>
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-t from-black/10 text-transparent"></div>

                    {/* Content Container */}
                    <div className={`
                        min-w-[480px] flex flex-col items-center justify-center px-12
                        transition-all duration-150 delay-75
                        ${isUnrolled ? 'opacity-100 blur-0 scale-100' : 'opacity-0 blur-md scale-90'}
                    `}>
                        <div className="flex items-center gap-4 text-[#3e2723]/60 mb-1">
                            <div className="h-[1px] w-8 bg-[#3e2723]/20"></div>
                            <span className="text-[8px] uppercase tracking-[0.5em] font-black">Divine Proclamation</span>
                            <div className="h-[1px] w-8 bg-[#3e2723]/20"></div>
                        </div>

                        <p className="font-display font-black text-lg md:text-xl tracking-[0.1em] text-center text-[#1a0f0a] leading-tight uppercase drop-shadow-sm italic max-w-[400px] break-words">
                            {message}
                        </p>

                        {/* Ancient Seal/Symbol in background */}
                        <div className="absolute opacity-5 -z-10 scale-150 rotate-12">
                            <Scroll className="w-24 h-24 text-[#3e2723]" />
                        </div>
                    </div>
                </div>

                {/* Right Roller */}
                <div className={`
                    relative z-20 w-8 h-28 bg-gradient-to-l from-[#1a0f0a] via-[#3e2723] to-[#2b1810] rounded-r shadow-[-8px_0_20px_rgba(0,0,0,0.6)] flex flex-col justify-between py-4 border-l border-[#1a0f0a]
                    transition-all duration-200 cubic-bezier(0.2, 0.8, 0.2, 1)
                    ${isUnrolled ? 'translate-x-[0px] rotate-y-[-360deg]' : '-translate-x-[calc(50%+2px)] rotate-y-0'}
                `}>
                    <div className="w-full h-[1px] bg-white/5 mx-auto"></div>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-bl from-[#5d4037] to-[#1a0f0a] border border-[#8d6e63]/30 absolute -top-4 -right-1 shadow-2xl flex items-center justify-center">
                        <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/20"></div>
                    </div>
                    <div className="w-10 h-10 rounded-full bg-gradient-to-tl from-[#5d4037] to-[#1a0f0a] border border-[#8d6e63]/30 absolute -bottom-4 -right-1 shadow-2xl flex items-center justify-center">
                        <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/20"></div>
                    </div>
                    <div className="w-full h-[1px] bg-white/5 mx-auto"></div>
                </div>

            </div>
        </div>
    );
};

export default AncientToast;
