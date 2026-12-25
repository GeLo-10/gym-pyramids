import React, { useState } from 'react';
import {
    Plus,
    Trash2,
    Settings,
    Image as ImageIcon,
    Layout,
    Move,
    Zap,
    Calendar,
    MousePointer2,
    ToggleLeft,
    ToggleRight,
    Save,
    ChevronRight,
    Search,
    Monitor,
    Smartphone
} from 'lucide-react';
import { FloatingDecoration } from '../../types';
import { dbStorage } from '../../database';

interface DecorationManagerProps {
    decorations: FloatingDecoration[];
    onUpdate: (decorations: FloatingDecoration[]) => void;
}

const DecorationManager: React.FC<DecorationManagerProps> = ({ decorations, onUpdate }) => {
    const [editingId, setEditingId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isUploading, setIsUploading] = useState(false);

    const editingDecoration = decorations.find(d => d.id === editingId);

    const handleAdd = () => {
        const newDec: FloatingDecoration = {
            id: crypto.randomUUID(),
            is_enabled: true,
            image_url: 'https://images.unsplash.com/photo-1548102268-35619323da76?q=80&w=200&auto=format&fit=crop', // Placeholder Lantern
            position: 'top-right',
            offset_x: 5,
            offset_y: 5,
            size: 120,
            animation_enabled: true,
            animation_direction: 'swing',
            animation_speed: 3,
            movement_distance: 20,
            z_index: 100,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        onUpdate([...decorations, newDec]);
        setEditingId(newDec.id);
    };

    const handleUpdate = (id: string, updates: Partial<FloatingDecoration>) => {
        onUpdate(decorations.map(d => d.id === id ? { ...d, ...updates, updated_at: new Date().toISOString() } : d));
    };

    const handleDelete = (id: string) => {
        if (confirm('Are you sure you want to banish this decoration?')) {
            onUpdate(decorations.filter(d => d.id !== id));
            if (editingId === id) setEditingId(null);
        }
    };

    const filteredDecorations = decorations.filter(d =>
        d.image_url.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.position.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in duration-500 pb-20">
            {/* List Section */}
            <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-950 p-6 border border-zinc-900 rounded-3xl shadow-2xl">
                    <div>
                        <h3 className="text-xl font-display font-black uppercase tracking-tighter">Empire Ornaments</h3>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black mt-1">Floating seasonal aesthetics</p>
                    </div>
                    <button
                        onClick={handleAdd}
                        className="px-6 py-2 bg-amber-500 text-black rounded-xl text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-xl shadow-amber-500/10 flex items-center gap-2"
                    >
                        <Plus size={14} /> Summon Decoration
                    </button>
                </div>

                <div className="space-y-4">
                    {filteredDecorations.map(d => (
                        <div
                            key={d.id}
                            onClick={() => setEditingId(d.id)}
                            className={`flex items-center gap-6 bg-zinc-950 p-4 border rounded-2xl cursor-pointer transition-all group ${editingId === d.id ? 'border-amber-500 ring-1 ring-amber-500/20 shadow-2xl shadow-amber-500/10' : 'border-zinc-900 hover:border-zinc-700'}`}
                        >
                            <div className="w-16 h-16 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center p-2 relative overflow-hidden">
                                <img src={d.image_url} className="w-full h-full object-contain drop-shadow-lg" alt="" />
                                {!d.is_enabled && <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-[8px] font-black uppercase tracking-widest">Dormant</div>}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1">
                                    <span className={`w-2 h-2 rounded-full ${d.is_enabled ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]' : 'bg-red-500'}`}></span>
                                    <p className="text-[10px] text-zinc-600 font-mono uppercase truncate">{d.id.slice(0, 8)}</p>
                                </div>
                                <p className="text-sm font-bold text-white uppercase tracking-wider">{d.position.replace('-', ' ')}</p>
                                <div className="flex gap-4 mt-1">
                                    <span className="text-[9px] font-black text-zinc-500 uppercase tracking-[0.2em]">{d.animation_direction}</span>
                                    <span className="text-[9px] font-black text-amber-500/60 font-mono">Z:{d.z_index}</span>
                                </div>
                            </div>

                            <div className="flex gap-2">
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleUpdate(d.id, { is_enabled: !d.is_enabled }); }}
                                    className={`p-2 rounded-lg border transition-all ${d.is_enabled ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                                >
                                    {d.is_enabled ? <ToggleRight size={18} /> : <ToggleLeft size={18} />}
                                </button>
                                <button
                                    onClick={(e) => { e.stopPropagation(); handleDelete(d.id); }}
                                    className="p-2 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all"
                                >
                                    <Trash2 size={18} />
                                </button>
                            </div>
                        </div>
                    ))}
                    {filteredDecorations.length === 0 && (
                        <div className="py-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                            <ImageIcon size={48} className="mx-auto text-zinc-800 mb-4 opacity-10" />
                            <p className="text-[10px] text-zinc-700 font-black uppercase tracking-widest">No spectral presence detected</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Editor Section */}
            <div className="relative">
                {editingDecoration ? (
                    <div className="bg-zinc-950 border border-zinc-900 rounded-[2.5rem] p-10 space-y-10 shadow-3xl sticky top-8">
                        <div className="flex items-center justify-between">
                            <h4 className="text-2xl font-display font-black uppercase tracking-tighter text-white">Spectral Editor</h4>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setEditingId(null)}
                                    className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-zinc-500 hover:text-white transition-all"
                                >
                                    <Plus size={20} className="rotate-45" />
                                </button>
                            </div>
                        </div>

                        {/* Image Setting */}
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                <ImageIcon size={12} /> Divine Manifestation (URL)
                            </label>
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={editingDecoration.image_url}
                                    onChange={(e) => handleUpdate(editingDecoration.id, { image_url: e.target.value })}
                                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-xs font-mono focus:border-amber-500 outline-none transition-all"
                                    placeholder="Paste transparent PNG/SVG URL..."
                                />
                                <div className="w-14 h-14 bg-zinc-900 rounded-2xl border border-zinc-800 flex items-center justify-center p-2 relative overflow-hidden group hover:border-amber-500 transition-all cursor-pointer">
                                    <input
                                        type="file"
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                                try {
                                                    setIsUploading(true);
                                                    const url = await dbStorage.uploadImage(file, 'decorations');
                                                    handleUpdate(editingDecoration.id, { image_url: url });
                                                } catch (err) {
                                                    alert("Upload failed");
                                                } finally {
                                                    setIsUploading(false);
                                                }
                                            }
                                        }}
                                    />
                                    {isUploading ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-amber-500"></div> : <ImageIcon size={20} className="text-zinc-700 group-hover:text-amber-500" />}
                                </div>
                            </div>
                            <div className="p-10 bg-black/40 border border-zinc-900 rounded-3xl flex items-center justify-center min-h-[200px] relative overflow-hidden group">
                                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-amber-500/5 to-transparent"></div>
                                <img
                                    src={editingDecoration.image_url}
                                    className="max-w-[150px] max-h-[150px] object-contain drop-shadow-[0_0_20px_rgba(245,158,11,0.3)] transition-all group-hover:scale-110"
                                    style={{
                                        width: `${editingDecoration.size}px`,
                                        animation: editingDecoration.animation_enabled ? `${editingDecoration.animation_direction} ${editingDecoration.animation_speed}s infinite ease-in-out` : 'none'
                                    }}
                                />
                                {editingDecoration.animation_enabled && (
                                    <style>{`
                                        @keyframes swing {
                                            0%, 100% { transform: translateY(0) rotate(0deg); }
                                            50% { transform: translateY(-${editingDecoration.movement_distance}px) rotate(5deg); }
                                        }
                                        @keyframes left-to-right {
                                            0%, 100% { transform: translateX(0); }
                                            50% { transform: translateX(${editingDecoration.movement_distance}px); }
                                        }
                                        @keyframes right-to-left {
                                            0%, 100% { transform: translateX(0); }
                                            50% { transform: translateX(-${editingDecoration.movement_distance}px); }
                                        }
                                    `}</style>
                                )}
                            </div>
                        </div>

                        {/* Position & Scale */}
                        <div className="grid grid-cols-2 gap-8">
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                    <Layout size={12} /> Anchor Point
                                </label>
                                <select
                                    value={editingDecoration.position}
                                    onChange={(e) => handleUpdate(editingDecoration.id, { position: e.target.value as any })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-[10px] font-black uppercase outline-none focus:border-amber-500 appearance-none"
                                >
                                    <option value="top-left">Top Left</option>
                                    <option value="top-right">Top Right</option>
                                    <option value="custom">Absolute Custom</option>
                                </select>
                            </div>
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                    <Move size={12} /> Magnitude (Size)
                                </label>
                                <div className="flex items-center gap-4">
                                    <input
                                        type="range"
                                        min="20"
                                        max="500"
                                        value={editingDecoration.size}
                                        onChange={(e) => handleUpdate(editingDecoration.id, { size: parseInt(e.target.value) })}
                                        className="flex-1 accent-amber-500"
                                    />
                                    <span className="text-[10px] font-mono font-black text-amber-500">{editingDecoration.size}px</span>
                                </div>
                            </div>
                        </div>

                        {/* Animation Controls */}
                        <div className="bg-zinc-900/40 rounded-3xl p-6 border border-zinc-900 space-y-8">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Zap size={14} className="text-amber-500" />
                                    <span className="text-[10px] font-black uppercase tracking-widest">Enchantment (Animation)</span>
                                </div>
                                <button
                                    onClick={() => handleUpdate(editingDecoration.id, { animation_enabled: !editingDecoration.animation_enabled })}
                                    className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${editingDecoration.animation_enabled ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-500'}`}
                                >
                                    {editingDecoration.animation_enabled ? 'Active' : 'Forged'}
                                </button>
                            </div>

                            {editingDecoration.animation_enabled && (
                                <div className="space-y-8 animate-in slide-in-from-top-4 duration-500">
                                    <div className="grid grid-cols-2 gap-4">
                                        {(['swing', 'left-to-right', 'right-to-left'] as const).map(dir => (
                                            <button
                                                key={dir}
                                                onClick={() => handleUpdate(editingDecoration.id, { animation_direction: dir })}
                                                className={`px-4 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest border transition-all ${editingDecoration.animation_direction === dir ? 'bg-amber-500/10 border-amber-500 text-amber-500' : 'bg-zinc-900 border-zinc-800 text-zinc-600'}`}
                                            >
                                                {dir.replace(/-/g, ' ')}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                        <div className="space-y-4">
                                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Temporal Speed</p>
                                            <input
                                                type="range" min="0.5" max="10" step="0.5"
                                                value={editingDecoration.animation_speed}
                                                onChange={(e) => handleUpdate(editingDecoration.id, { animation_speed: parseFloat(e.target.value) })}
                                                className="w-full accent-amber-500"
                                            />
                                        </div>
                                        <div className="space-y-4">
                                            <p className="text-[9px] font-black text-zinc-600 uppercase tracking-widest">Phase Distance</p>
                                            <input
                                                type="range" min="5" max="100"
                                                value={editingDecoration.movement_distance}
                                                onChange={(e) => handleUpdate(editingDecoration.id, { movement_distance: parseInt(e.target.value) })}
                                                className="w-full accent-amber-500"
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Schedule & Metadata */}
                        <div className="grid grid-cols-2 gap-8">
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                    <Calendar size={12} /> Start Date
                                </label>
                                <input
                                    type="date"
                                    value={editingDecoration.start_date || ''}
                                    onChange={(e) => handleUpdate(editingDecoration.id, { start_date: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-[10px] font-black text-zinc-400 outline-none focus:border-amber-500"
                                />
                            </div>
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                    <Calendar size={12} /> End Date
                                </label>
                                <input
                                    type="date"
                                    value={editingDecoration.end_date || ''}
                                    onChange={(e) => handleUpdate(editingDecoration.id, { end_date: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-[10px] font-black text-zinc-400 outline-none focus:border-amber-500"
                                />
                            </div>
                        </div>

                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                <MousePointer2 size={12} /> Divine Link (URL)
                            </label>
                            <input
                                type="text"
                                value={editingDecoration.click_url || ''}
                                onChange={(e) => handleUpdate(editingDecoration.id, { click_url: e.target.value })}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-xs font-mono focus:border-amber-500 outline-none transition-all"
                                placeholder="https://..."
                            />
                        </div>

                        <div className="pt-6 border-t border-zinc-900 flex justify-end">
                            <button
                                onClick={() => setEditingId(null)}
                                className="px-10 py-4 bg-amber-500 text-black text-[10px] font-black uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-2xl shadow-amber-500/20"
                            >
                                Commit Spell
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="h-full bg-zinc-950 border border-zinc-900 border-dashed rounded-[2.5rem] flex flex-col items-center justify-center p-20 text-center opacity-40">
                        <Plus size={48} className="text-zinc-800 mb-6" />
                        <h4 className="text-xl font-display font-black uppercase tracking-widest text-zinc-700">Select an Object to Edit</h4>
                        <p className="text-[10px] text-zinc-800 uppercase tracking-widest font-black mt-2">Modify spectral properties in this chamber</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DecorationManager;
