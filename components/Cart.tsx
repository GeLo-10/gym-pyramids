import React, { useState, useEffect } from 'react';
import { Product, CartItem, ViewState } from '../types';
import { Trash2, Plus, Minus, X, Scroll, ArrowRight, ShieldCheck, Flame } from 'lucide-react';
import { effectivePrice, isSaleActive } from '../lib/sale';
import { bestOfferFor, cartLineKey, type AppliedOffer } from '../lib/offers';
import { Offer } from '../types';

interface CartProps {
    items: CartItem[];
    offers?: Offer[];
    onUpdateQuantity: (id: string, delta: number) => void;
    onRemove: (id: string) => void;
    onCheckout: () => void;
    onClose: () => void;
}

const Cart: React.FC<CartProps> = ({ items, offers = [], onUpdateQuantity, onRemove, onCheckout, onClose }) => {
    const [isUnrolled, setIsUnrolled] = useState(false);
    // Prices respect a timed sale that has ended, so a stale cart never charges
    // a discount that is no longer running.
    const now = Date.now();
    const applied: AppliedOffer | null = bestOfferFor(offers, items, now);
    const subtotal = items.reduce((acc, item) => acc + effectivePrice(item, now) * item.quantity, 0);
    const total = Math.max(0, subtotal - (applied?.savings || 0));

    useEffect(() => {
        const timer = setTimeout(() => setIsUnrolled(true), 100);
        return () => clearTimeout(timer);
    }, []);

    const handleClose = () => {
        setIsUnrolled(false);
        setTimeout(onClose, 800);
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 md:p-8 overflow-hidden bg-black/98 backdrop-blur-3xl">

            {/* Immersive Background Glow */}
            <div className={`absolute inset-0 bg-amber-500/5 transition-opacity duration-1000 ${isUnrolled ? 'opacity-100' : 'opacity-0'}`}></div>

            {/* Vertical Unrolling Manuscript Container */}
            <div className="relative w-full max-w-3xl h-full flex flex-col items-center justify-center perspective-[2000px]">

                {/* TOP ROLLER */}
                <div
                    className={`
                        absolute z-50 w-full max-w-[95%] h-7 bg-gradient-to-b from-[#1a0f0a] via-[#3d2b1f] to-[#0a0505] rounded-full shadow-[0_15px_40px_rgba(0,0,0,0.9)] flex items-center justify-between px-12 border-b border-white/5
                        transition-all duration-1000 cubic-bezier(0.2, 0.8, 0.2, 1)
                    `}
                    style={{
                        transform: isUnrolled ? 'translateY(calc(-39.5vh + 20px)) rotateX(0deg)' : 'translateY(0) rotateX(0deg)',
                    }}
                >
                    <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.4)] animate-pulse"></div>
                    <div className="flex gap-3 items-center">
                        <div className="h-[2px] w-16 bg-gradient-to-r from-transparent via-amber-500/40 to-transparent"></div>
                        <Scroll className="text-amber-500/50 w-4 h-4" />
                        <div className="h-[2px] w-16 bg-gradient-to-l from-transparent via-amber-500/40 to-transparent"></div>
                    </div>
                    <div className="w-4 h-4 rounded-full bg-amber-500/10 border border-amber-500/40 shadow-[0_0_15px_rgba(245,158,11,0.4)] animate-pulse"></div>

                    {/* Golden Decorative Ends */}
                    <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-10 bg-gradient-to-r from-amber-600 via-amber-400 to-amber-700 rounded-l-lg border-y border-amber-300/20 shadow-2xl"></div>
                    <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-10 bg-gradient-to-l from-amber-600 via-amber-400 to-amber-700 rounded-r-lg border-y border-amber-300/20 shadow-2xl"></div>
                </div>

                {/* THE PARCHMENT (Manuscript Body) */}
                <div
                    className={`
                        relative w-full max-w-[94%] bg-[#0a0505] overflow-hidden shadow-[inset_0_0_150px_rgba(0,0,0,0.95)] border-x-[6px] border-[#1a0f0a] flex flex-col
                        transition-all duration-1000 cubic-bezier(0.2, 0.8, 0.2, 1)
                    `}
                    style={{
                        height: isUnrolled ? '78vh' : '0vh',
                        opacity: isUnrolled ? 1 : 0
                    }}
                >
                    {/* High-Fidelity Textures */}
                    <div className="absolute inset-0 opacity-25 bg-[url('https://www.transparenttextures.com/patterns/black-paper.png')] pointer-events-none"></div>
                    <div className="absolute inset-0 opacity-15 bg-[url('https://www.transparenttextures.com/patterns/aged-paper.png')] mix-blend-screen pointer-events-none"></div>
                    <div className="absolute inset-0 bg-gradient-to-b from-amber-900/10 via-transparent to-amber-900/10 pointer-events-none"></div>

                    {/* Unified Content Stream */}
                    <div className={`
                        flex flex-col h-full w-full transition-all duration-700 delay-500
                        ${isUnrolled ? 'opacity-100 blur-0' : 'opacity-0 blur-xl'}
                    `}>
                        {/* Header - Minimalist for space */}
                        <div className="relative z-10 px-8 pt-6 pb-2 text-center shrink-0">
                            <h2 className="text-lg md:text-2xl font-display font-bold text-amber-300 uppercase tracking-normal">Your Cart</h2>

                            <button
                                onClick={handleClose}
                                className="absolute top-4 right-6 p-3 text-zinc-500 hover:text-amber-400 transition-all duration-500 hover:bg-white/5 rounded-full group bg-black/40 border border-white/5"
                            >
                                <X size={24} className="group-hover:scale-110" />
                            </button>
                        </div>

                        {/* Cart Items List & Footer (Scrollable Area) */}
                        <div className="relative z-10 flex-1 overflow-y-auto px-6 md:px-12 py-4 custom-scrollbar flex flex-col">
                            {items.length === 0 ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-center py-20">
                                    <div className="w-32 h-32 rounded-full border-2 border-dashed border-amber-500/20 flex items-center justify-center mb-10 relative">
                                        <div className="absolute inset-0 rounded-full bg-amber-500/5 animate-pulse"></div>
                                        <Plus className="w-12 h-12 text-amber-500/20" />
                                    </div>
                                    <h3 className="text-amber-100 font-sans text-base md:text-lg font-medium mb-4">Your cart is empty.</h3>
                                    <button
                                        onClick={handleClose}
                                        className="mt-12 px-16 py-5 bg-gradient-to-r from-amber-700 to-amber-900 text-black text-xs font-black uppercase tracking-[0.5em] hover:from-amber-600 hover:to-amber-800 transition-all shadow-[0_10px_40px_rgba(0,0,0,0.5)] active:scale-95"
                                    >
                                        Return to Armory
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-8 max-w-4xl mx-auto w-full flex-1">
                                    {items.map((item) => (
                                        <div key={item.id} className="group flex flex-row gap-6 pb-6 border-b border-white/10 last:border-0 relative items-center hover:bg-white/[0.03] -mx-4 px-4 transition-all duration-500 rounded-xl">
                                            <div className="relative shrink-0">
                                                <div className="w-20 h-20 md:w-28 md:h-28 bg-zinc-900/50 backdrop-blur-md border border-white/20 overflow-hidden shadow-2xl transition-all duration-700 group-hover:border-amber-500/60">
                                                    <img
                                                        src={item.image}
                                                        alt={item.name}
                                                        className="w-full h-full object-cover opacity-95 group-hover:opacity-100 group-hover:scale-110 transition-all duration-1000"
                                                    />
                                                </div>
                                                <div className="absolute -top-2 -right-2 bg-gradient-to-br from-amber-400 to-amber-600 text-black text-[10px] font-black w-7 h-7 flex items-center justify-center rounded-full shadow-[0_0_15px_rgba(245,158,11,0.6)] z-20 border border-black">
                                                    {item.quantity}
                                                </div>
                                                {item.design && (
                                                    <div className="absolute -bottom-2 -left-2 w-12 h-12 md:w-14 md:h-14 rounded-full overflow-hidden border-[2px] border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.5)] z-20 bg-zinc-900" title={`Design: ${item.design.name}`}>
                                                        <img src={item.design.image_url} alt={item.design.name} className="w-full h-full object-cover" />
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex-1 flex flex-col gap-3">
                                                <div className="flex flex-row justify-between items-start gap-4">
                                                    <div>
                                                        <h4 className="text-transparent bg-clip-text bg-gradient-to-r from-amber-50 via-white to-amber-100 font-brand font-bold text-sm md:text-lg uppercase tracking-tighter leading-none group-hover:from-amber-400 group-hover:to-white transition-all duration-500">{item.name}</h4>
                                                        <span className="text-[9px] text-amber-500 uppercase font-black tracking-[0.3em] mt-1 block opacity-80">{item.category}</span>
                                                        <span className="text-[10px] text-zinc-300 font-bold uppercase tracking-[0.2em] mt-1 block">
                                                            {item.selected_size && <span className="text-white">Size {item.selected_size}</span>}
                                                            {item.selected_color && <span className="text-white ml-2">Color {item.selected_color}</span>}
                                                            {item.design && (
                                                                <span className="text-amber-400 ml-2">Design: {item.design.name}</span>
                                                            )}
                                                        </span>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        {isSaleActive(item, now) ? (
                                                            <div className="flex flex-col items-end">
                                                                <span className="text-amber-400 font-mono font-bold text-base md:text-xl drop-shadow-[0_0_10px_rgba(245,158,11,0.6)]">${item.sale_price!.toFixed(2)}</span>
                                                                <span className="text-zinc-500 text-[9px] font-mono line-through opacity-70">${item.price.toFixed(2)}</span>
                                                            </div>
                                                        ) : (
                                                            <span className="text-amber-400 font-mono font-bold text-base md:text-xl drop-shadow-[0_0_10px_rgba(245,158,11,0.6)]">${item.price.toFixed(2)}</span>
                                                        )}
                                                        {(applied?.freeUnits?.[cartLineKey(item)] || 0) > 0 && (
                                                            <span className="block text-[9px] font-black uppercase tracking-widest text-green-400 mt-0.5">
                                                                {applied!.freeUnits[cartLineKey(item)]} free
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between mt-auto">
                                                    <div className="flex items-center gap-2 bg-white/5 p-1 border border-white/10 rounded-md">
                                                        <button onClick={() => onUpdateQuantity(item.id, -1)} className="p-2 text-zinc-300 hover:text-amber-400 transition-colors"><Minus size={16} /></button>
                                                        <div className="min-w-[30px] text-center">
                                                            <span className="text-white font-mono font-black text-lg">{item.quantity}</span>
                                                        </div>
                                                        <button onClick={() => onUpdateQuantity(item.id, 1)} className="p-2 text-zinc-300 hover:text-amber-400 transition-colors"><Plus size={16} /></button>
                                                    </div>

                                                    <button
                                                        onClick={() => onRemove(item.id)}
                                                        className="group/trash p-2 text-zinc-500 hover:text-red-500 transition-all flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.5em]"
                                                    >
                                                        <Trash2 size={16} className="group-hover/trash:-rotate-12 transition-all" />
                                                        <span className="opacity-0 md:opacity-40 group-hover/trash:opacity-100 hidden md:inline">Void Item</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Scrollable Footer */}
                            {items.length > 0 && (
                                <div className="mt-12 pt-8 pb-10 border-t border-white/10 max-w-4xl mx-auto w-full">
                                    <div className="flex justify-between items-center text-zinc-400 text-xs font-black uppercase tracking-[0.4em] mb-4 px-2">
                                        <span>Inventory Value</span>
                                        <span className="font-mono text-base text-amber-500/80">${subtotal.toFixed(2)}</span>
                                    </div>
                                    {applied && (
                                        <div className="flex justify-between items-center px-2 mb-4">
                                            <span className="text-green-400 text-[10px] font-black uppercase tracking-widest truncate" title={applied.label}>
                                                {applied.label}
                                            </span>
                                            <span className="font-mono text-sm text-green-400">-${applied.savings.toFixed(2)}</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between items-center bg-white/[0.03] backdrop-blur-xl px-6 py-6 border border-amber-500/20 rounded-md relative overflow-hidden group shadow-[inset_0_0_30px_rgba(245,158,11,0.05)] mb-8">
                                        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-amber-500/60 to-transparent"></div>
                                        <span className="text-amber-100 text-lg font-brand font-bold uppercase tracking-[0.15em] ml-2">Sacred Total</span>
                                        <span className="text-amber-500 text-2xl md:text-3xl font-mono font-bold drop-shadow-[0_0_20px_rgba(245,158,11,0.6)] animate-pulse-slow">${total.toFixed(2)}</span>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <button
                                            onClick={handleClose}
                                            className="px-6 py-5 border border-zinc-700 text-zinc-400 text-[10px] font-black uppercase tracking-[0.4em] hover:bg-white/5 hover:text-white hover:border-white/20 transition-all active:scale-95"
                                        >
                                            Return to Sanctuary
                                        </button>
                                        <button
                                            onClick={onCheckout}
                                            className="px-6 py-5 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 text-black text-[11px] font-black uppercase tracking-[0.4em] hover:from-amber-400 hover:to-amber-600 hover:shadow-[0_0_40px_rgba(245,158,11,0.4)] hover:-translate-y-1 transition-all active:scale-95 flex items-center justify-center gap-4 group border border-white/10"
                                        >
                                            Finalize Decree <Flame size={18} className="group-hover:animate-bounce" />
                                        </button>
                                    </div>

                                    <div className="mt-8 flex items-center justify-center gap-3 opacity-50">
                                        <ShieldCheck size={16} className="text-amber-500" />
                                        <span className="text-[9px] font-black uppercase tracking-[0.4em] text-zinc-400">Secured by the Pharaoh's High Council</span>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* BOTTOM ROLLER */}
                <div
                    className={`
                        absolute z-50 w-full max-w-[95%] h-7 bg-gradient-to-t from-[#1a0f0a] via-[#3d2b1f] to-[#0a0505] rounded-full shadow-[0_-15px_40px_rgba(0,0,0,0.9)] flex items-center justify-center px-12 border-t border-white/5
                        transition-all duration-1000 cubic-bezier(0.2, 0.8, 0.2, 1)
                    `}
                    style={{
                        transform: isUnrolled ? 'translateY(calc(39.5vh - 20px))' : 'translateY(0)',
                    }}
                >
                    <div className="w-[60%] h-[1px] bg-gradient-to-r from-transparent via-amber-500/30 to-transparent"></div>

                    {/* Golden Decorative Ends */}
                    <div className="absolute -left-3 top-1/2 -translate-y-1/2 w-6 h-10 bg-gradient-to-r from-amber-600 via-amber-400 to-amber-700 rounded-l-lg border-y border-amber-300/20 shadow-2xl"></div>
                    <div className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-10 bg-gradient-to-l from-amber-600 via-amber-400 to-amber-700 rounded-r-lg border-y border-amber-300/20 shadow-2xl"></div>
                </div>

            </div>

            <style>{`
                .custom-scrollbar::-webkit-scrollbar {
                    width: 8px;
                }
                .custom-scrollbar::-webkit-scrollbar-track {
                    background: rgba(0, 0, 0, 0.6);
                    border-radius: 10px;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb {
                    background: linear-gradient(to bottom, #b45309, #f59e0b, #b45309);
                    border-radius: 10px;
                    border: 2px solid #0a0505;
                }
                .custom-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: linear-gradient(to bottom, #d97706, #fbbf24, #d97706);
                }
                .animate-pulse-slow {
                    animation: pulse-slow 3s cubic-bezier(0.4, 0, 0.6, 1) infinite;
                }
                @keyframes pulse-slow {
                    0%, 100% { opacity: 1; filter: brightness(1); }
                    50% { opacity: 0.7; filter: brightness(1.4); }
                }
            `}</style>
        </div>
    );
};

export default Cart;