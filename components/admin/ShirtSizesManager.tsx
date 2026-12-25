import React, { useMemo, useState } from 'react';
import { SiteSettings, SleeveType } from '../../types';
import { Shirt, Plus, Minus, X, Check, RotateCcw, AlertCircle } from 'lucide-react';
import { FIXED_SHIRT_COLORS, DEFAULT_HOT_SIZES, DEFAULT_COLD_SIZES, totalShirtStock } from '../../lib/shirtStock';

interface ShirtSizesManagerProps {
    settings: SiteSettings;
    onUpdate: (s: SiteSettings) => void;
}

const COLOR_CHIP: Record<string, string> = {
    red: '#e11d48',
    black: '#111111',
    white: '#ffffff',
};

type DraftStocks = Record<SleeveType, Record<string, Record<string, number>>>;

function defaultSizes(sleeve: SleeveType): string[] {
    return sleeve === 'long' ? [...DEFAULT_COLD_SIZES] : [...DEFAULT_HOT_SIZES];
}

// Build an editable local matrix from saved settings (auto-migrates the old
// flat {color: total} shape by keeping each color's total on the first size).
function buildDraft(settings: SiteSettings): { sizes: Record<SleeveType, string[]>; stocks: DraftStocks } {
    const sizes: Record<SleeveType, string[]> = { short: defaultSizes('short'), long: defaultSizes('long') };
    const stocks: DraftStocks = { short: {}, long: {} };
    for (const sleeve of ['short', 'long'] as SleeveType[]) {
        const configured = settings.shirt_sizes?.[sleeve];
        if (configured && Array.isArray(configured) && configured.filter(Boolean).length > 0) {
            sizes[sleeve] = configured.filter(Boolean) as string[];
        }
    }
    for (const sleeve of ['short', 'long'] as SleeveType[]) {
        const raw = settings.shirt_stocks?.[sleeve];
        if (!raw) continue;
        const firstSize = sizes[sleeve][0];
        const keys = Object.keys(raw);
        const looksFlat = keys.length > 0 && keys.every(k => FIXED_SHIRT_COLORS.includes(k.toLowerCase()));
        const matrix: Record<string, Record<string, number>> = {};
        if (looksFlat && firstSize) {
            // legacy: { color: total } -> put each total on the first size, preserving totals
            const row: Record<string, number> = {};
            for (const c of keys) {
                const v = (raw as Record<string, number>)[c];
                if (typeof v === 'number' && v > 0) row[c] = v;
            }
            matrix[firstSize] = row;
        } else {
            const asMatrix = raw as Record<string, Record<string, number>>;
            for (const [size, row] of Object.entries(asMatrix)) {
                if (row && sizes[sleeve].includes(size)) matrix[size] = { ...row };
            }
        }
        stocks[sleeve] = matrix;
    }
    return { sizes, stocks };
}

interface SizePanelProps {
    sleeve: SleeveType;
    title: string;
    sub: string;
    sizes: string[];
    stocks: Record<string, Record<string, number>>;
    newSize: string;
    onNewSize: (v: string) => void;
    onAddSize: (sleeve: SleeveType, raw: string) => void;
    onRemoveSize: (sleeve: SleeveType, size: string) => void;
    onSetCell: (sleeve: SleeveType, size: string, color: string, value: number) => void;
    onRowTotal: (sleeve: SleeveType, size: string) => number;
    onPanelTotal: (sleeve: SleeveType) => number;
}

// Module-scope component: stable identity across re-renders, so React does not
// unmount/remount it on every stock edit (which was resetting the horizontal
// scroll position and losing focus when editing the rightmost "white" column).
const SizePanel: React.FC<SizePanelProps> = ({ sleeve, title, sub, sizes, stocks, newSize, onNewSize, onAddSize, onRemoveSize, onSetCell, onRowTotal, onPanelTotal }) => {
    return (
        <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8">
            <div className="flex items-center gap-3 mb-1">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${sleeve === 'short' ? 'bg-amber-500 text-black' : 'bg-sky-500/15 text-sky-400'}`}>
                    <Shirt size={18} />
                </div>
                <h3 className="text-sm font-display font-black uppercase tracking-wider">{title}</h3>
                <span className="ml-auto text-[10px] font-black uppercase tracking-widest text-zinc-600">
                    Total: <span className="text-amber-500">{onPanelTotal(sleeve)}</span>
                </span>
            </div>
            <p className="text-[10px] text-zinc-600 font-black uppercase tracking-widest mb-6">{sub}</p>

            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-3">Stock per size × color</p>

            {sizes.length === 0 ? (
                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-700 mb-6">No sizes configured. Add one below.</p>
            ) : (
                <div className="rounded-2xl border border-zinc-800 overflow-x-auto mb-6">
                    <div className="min-w-[480px]">
                        <div className="grid grid-cols-[56px_repeat(3,1fr)] bg-zinc-900/60 border-b border-zinc-800">
                            <div className="p-2.5"></div>
                            {FIXED_SHIRT_COLORS.map(color => (
                                <div key={color} className="p-2.5 flex items-center justify-center gap-1.5">
                                    <span className="w-3 h-3 rounded-full border border-white/20 flex-shrink-0" style={{ backgroundColor: COLOR_CHIP[color], boxShadow: `0 0 6px ${COLOR_CHIP[color]}66` }}></span>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-zinc-400">{color}</span>
                                </div>
                            ))}
                        </div>
                        {sizes.map((size, idx) => (
                            <div key={size} className={`grid grid-cols-[56px_repeat(3,1fr)] ${idx % 2 ? 'bg-zinc-900/30' : 'bg-transparent'} border-t border-zinc-800/60 first:border-t-0`}>
                                <div className="p-2.5 flex items-center justify-between gap-1">
                                    <span className="text-xs font-black text-white">{size}</span>
                                    <span className="text-[8px] font-black uppercase tracking-wider text-zinc-600">{onRowTotal(sleeve, size)}</span>
                                </div>
                                {FIXED_SHIRT_COLORS.map(color => {
                                const qty = stocks[size]?.[color] || 0;
                                return (
                                    <div key={color} className="p-1.5 flex items-center justify-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => onSetCell(sleeve, size, color, qty - 1)}
                                            className="w-6 h-6 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-red-500 hover:border-red-500/40 transition-all shrink-0"
                                            title={`Remove 1 ${size} ${color}`}
                                        >
                                            <Minus size={12} />
                                        </button>
                                        <input
                                            type="number"
                                            min="0"
                                            value={qty}
                                            onChange={(e) => onSetCell(sleeve, size, color, parseInt(e.target.value) || 0)}
                                            onFocus={(e) => e.target.select()}
                                            placeholder="0"
                                            className={`w-11 bg-black border rounded-lg px-0.5 py-1 text-center text-sm font-black tabular-nums outline-none transition-all ${qty > 0 ? 'text-amber-500 border-amber-500/40 focus:border-amber-500' : 'text-zinc-600 border-zinc-800 focus:border-zinc-600'}`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => onSetCell(sleeve, size, color, qty + 1)}
                                            className="w-6 h-6 rounded-lg bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 hover:text-amber-500 hover:border-amber-500/40 transition-all shrink-0"
                                            title={`Add 1 ${size} ${color}`}
                                        >
                                            <Plus size={12} />
                                        </button>
                                    </div>
                                );
                            })}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            <p className="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-3">Available sizes</p>
            <div className="flex flex-wrap gap-2 mb-6">
                {sizes.map(size => (
                    <div key={size} className="flex items-center gap-1.5 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl group hover:border-red-500/40 transition-all">
                        <span className="text-xs font-black text-white">{size}</span>
                        <button onClick={() => onRemoveSize(sleeve, size)} className="text-zinc-600 hover:text-red-500 transition-colors" title={`Remove ${size}`}>
                            <X size={12} />
                        </button>
                    </div>
                ))}
            </div>

            <div className="flex items-center gap-2">
                <input
                    value={newSize}
                    onChange={(e) => onNewSize(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAddSize(sleeve, newSize); } }}
                    placeholder="e.g. XS"
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs font-black uppercase tracking-widest focus:border-amber-500 outline-none"
                />
                <button
                    onClick={() => onAddSize(sleeve, newSize)}
                    className="px-4 py-3 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-amber-500 transition-all flex items-center gap-1.5 text-xs font-black uppercase tracking-widest"
                >
                    <Plus size={14} /> Add
                </button>
            </div>
        </div>
    );
};

const ShirtSizesManager: React.FC<ShirtSizesManagerProps> = ({ settings, onUpdate }) => {
    const initial = useMemo(() => buildDraft(settings), [settings]);
    const [sizes, setSizes] = useState<Record<SleeveType, string[]>>(initial.sizes);
    const [stocks, setStocks] = useState<DraftStocks>(initial.stocks);
    const [dirty, setDirty] = useState(false);
    const [newSizeShort, setNewSizeShort] = useState('');
    const [newSizeLong, setNewSizeLong] = useState('');

    const setCell = (sleeve: SleeveType, size: string, color: string, value: number) => {
        const v = Math.max(0, Math.floor(value) || 0);
        setStocks(prev => {
            const next = { ...prev };
            const sleeveStack = { ...(next[sleeve] || {}) };
            const row = { ...(sleeveStack[size] || {}) };
            if (v > 0) row[color] = v; else delete row[color];
            if (Object.keys(row).length > 0) sleeveStack[size] = row; else delete sleeveStack[size];
            next[sleeve] = sleeveStack;
            return next;
        });
        setDirty(true);
    };

    const addSize = (sleeve: SleeveType, raw: string) => {
        const s = raw.trim().toUpperCase();
        if (!s) return;
        setSizes(prev => {
            if (prev[sleeve].includes(s)) return prev;
            return { ...prev, [sleeve]: [...prev[sleeve], s] };
        });
        setDirty(true);
        if (sleeve === 'short') setNewSizeShort(''); else setNewSizeLong('');
    };

    const removeSize = (sleeve: SleeveType, size: string) => {
        setSizes(prev => ({ ...prev, [sleeve]: prev[sleeve].filter(s => s !== size) }));
        setStocks(prev => {
            const next = { ...prev };
            const sleeveStack = { ...(next[sleeve] || {}) };
            delete sleeveStack[size];
            next[sleeve] = sleeveStack;
            return next;
        });
        setDirty(true);
    };

    const reset = () => {
        const fresh = buildDraft(settings);
        setSizes(fresh.sizes);
        setStocks(fresh.stocks);
        setDirty(false);
    };

    const confirm = () => {
        const sorted = (sleeve: SleeveType) => {
            const list = sizes[sleeve];
            const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '4XL', '5XL'];
            return [...list].sort((a, b) => {
                const ia = order.indexOf(a); const ib = order.indexOf(b);
                return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            });
        };
        const shirt_sizes = { short: sorted('short'), long: sorted('long') };
        const shirt_stocks: Record<SleeveType, Record<string, Record<string, number>>> = { short: {}, long: {} };
        for (const sleeve of ['short', 'long'] as SleeveType[]) {
            for (const size of sizes[sleeve]) {
                const row = stocks[sleeve]?.[size];
                if (row && Object.keys(row).length > 0) shirt_stocks[sleeve][size] = { ...row };
            }
        }
        onUpdate({ ...settings, shirt_sizes, shirt_stocks });
        setDirty(false);
    };

    const rowTotal = (sleeve: SleeveType, size: string) =>
        FIXED_SHIRT_COLORS.reduce((acc, c) => acc + (stocks[sleeve]?.[size]?.[c] || 0), 0);

    const panelTotal = (sleeve: SleeveType) =>
        sizes[sleeve].reduce((acc, sz) => acc + rowTotal(sleeve, sz), 0);

    return (
        <div className="space-y-8 animate-in fade-in duration-500 max-w-7xl">
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-lg font-display font-black uppercase tracking-tighter">Shirt Sizes & Stock</h2>
                    <p className="text-[11px] text-zinc-600 font-black uppercase tracking-widest mt-1">Set the stock for every size × color combo — separately for short and long sleeves. A shirt only shows colors that have stock here. Best Sellers & New Arrivals manage their own sizes/colors in their product.</p>
                </div>
            </div>

            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-6 flex items-center gap-4 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Fixed Colors:</span>
                {FIXED_SHIRT_COLORS.map(color => (
                    <div key={color} className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-xl">
                        <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: COLOR_CHIP[color], boxShadow: `0 0 8px ${COLOR_CHIP[color]}66` }}></span>
                        <span className="text-[10px] font-black uppercase tracking-widest text-zinc-300">{color}</span>
                    </div>
                ))}
                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-700 ml-auto">Applied to every regular shirt automatically</span>
            </div>

            {dirty && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 text-amber-400">
                    <AlertCircle size={14} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Unsaved changes — click Confirm Sizes & Stock below to apply.</span>
                </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <SizePanel
                    sleeve="short"
                    title="Short Sleeves"
                    sub="Stock and sizes for all short-sleeve shirts"
                    sizes={sizes.short}
                    stocks={stocks.short}
                    newSize={newSizeShort}
                    onNewSize={setNewSizeShort}
                    onAddSize={addSize}
                    onRemoveSize={removeSize}
                    onSetCell={setCell}
                    onRowTotal={rowTotal}
                    onPanelTotal={panelTotal}
                />
                <SizePanel
                    sleeve="long"
                    title="Long Sleeves"
                    sub="Stock and sizes for all long-sleeve shirts"
                    sizes={sizes.long}
                    stocks={stocks.long}
                    newSize={newSizeLong}
                    onNewSize={setNewSizeLong}
                    onAddSize={addSize}
                    onRemoveSize={removeSize}
                    onSetCell={setCell}
                    onRowTotal={rowTotal}
                    onPanelTotal={panelTotal}
                />
            </div>

            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-6 flex flex-wrap items-center gap-4 sticky bottom-4">
                <div className="flex-1">
                    <p className="text-[10px] font-black uppercase tracking-widest text-zinc-600">
                        {dirty ? <span className="text-amber-400">Draft — not saved yet</span> : <span className="text-green-500">All changes saved</span>}
                    </p>
                    <p className="text-[9px] text-zinc-700 font-mono mt-0.5">Short total: {panelTotal('short')} · Long total: {panelTotal('long')}</p>
                </div>
                <button
                    onClick={reset}
                    className="px-5 py-3 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-white transition-all flex items-center gap-2 text-xs font-black uppercase tracking-widest"
                >
                    <RotateCcw size={14} /> Discard
                </button>
                <button
                    onClick={confirm}
                    className={`px-8 py-3 rounded-xl flex items-center gap-2 text-xs font-black uppercase tracking-widest transition-all ${dirty ? 'bg-amber-500 text-black hover:scale-105 shadow-lg shadow-amber-500/20' : 'bg-zinc-900 text-zinc-600 border border-zinc-800 cursor-not-allowed'}`}
                    disabled={!dirty}
                >
                    <Check size={14} /> Confirm Sizes & Stock
                </button>
            </div>
        </div>
    );
};

export default ShirtSizesManager;