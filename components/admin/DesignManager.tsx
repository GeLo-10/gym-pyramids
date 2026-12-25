import React, { useState } from 'react';
import { SiteSettings, ShirtDesign, ShirtColor, SleeveType } from '../../types';
import { Palette, Plus, X, Image as ImageIcon, Star, Search, Trash2, Eye, EyeOff } from 'lucide-react';
import { dbStorage } from '../../database';

interface DesignManagerProps {
    settings: SiteSettings;
    onUpdate: (s: SiteSettings) => void;
}

const COLOR_LIST: { value: ShirtColor; label: string; chip: string }[] = [
    { value: 'red', label: 'Red', chip: 'bg-red-500/20 text-red-400 border-red-500/30' },
    { value: 'black', label: 'Black', chip: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30' },
    { value: 'white', label: 'White', chip: 'bg-white/10 text-zinc-200 border-white/30' },
];

const SLEEVE_LIST: { value: SleeveType; label: string; icon: string }[] = [
    { value: 'short', label: 'Short Sleeves', icon: '💪' },
    { value: 'long', label: 'Long Sleeves', icon: '🕶️' },
];

const DesignManager: React.FC<DesignManagerProps> = ({ settings, onUpdate }) => {
    const designs: ShirtDesign[] = Array.isArray(settings.designs) ? settings.designs : [];
    const [filter, setFilter] = useState<'all' | ShirtColor>('all');
    const [sleeveFilter, setSleeveFilter] = useState<'all' | SleeveType>('all');
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<ShirtDesign | null>(null);
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

    const saveDesigns = (next: ShirtDesign[]) => {
        onUpdate({ ...settings, designs: next });
    };

    const filtered = designs.filter(d => {
        const matchColor = filter === 'all' || d.color === filter;
        const matchSleeve = sleeveFilter === 'all' || (d.sleeve || 'short') === sleeveFilter;
        const matchSearch = d.name.toLowerCase().includes(search.toLowerCase());
        return matchColor && matchSleeve && matchSearch;
    });

    const openNew = () => {
        setEditing({ id: crypto.randomUUID(), name: '', color: 'black', sleeve: 'short', image_url: '', is_enabled: true });
        setIsEditorOpen(true);
    };

    const openEdit = (d: ShirtDesign) => {
        setEditing({ ...d });
        setIsEditorOpen(true);
    };

    const save = () => {
        if (!editing) return;
        if (!editing.name.trim()) { alert('Please give the design a name.'); return; }
        if (!editing.image_url) { alert('Please add a design image.'); return; }
        const exists = designs.some(d => d.id === editing.id);
        saveDesigns(exists ? designs.map(d => d.id === editing.id ? editing : d) : [...designs, editing]);
        setIsEditorOpen(false);
        setEditing(null);
    };

    const remove = (id: string) => {
        if (window.confirm('Delete this design?')) saveDesigns(designs.filter(d => d.id !== id));
    };

    const toggleEnabled = (id: string) => {
        saveDesigns(designs.map(d => d.id === id ? { ...d, is_enabled: !d.is_enabled } : d));
    };

    const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'front' | 'back') => {
        const file = e.target.files?.[0];
        if (!file || !editing) return;
        try {
            setIsUploading(true);
            const url = await dbStorage.uploadImage(file, 'designs');
            const updated = target === 'front'
                ? { ...editing, image_url: url }
                : { ...editing, back_image_url: url };
            setEditing(updated);
        } catch (err) {
            alert('Upload failed');
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Header with counter */}
            <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl p-8 relative">
                <div className="absolute top-0 right-0 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative">
                    <div className="flex items-center gap-4">
                        <div className="p-3 bg-amber-500 text-black rounded-2xl shadow-lg shadow-amber-500/20">
                            <Palette size={24} />
                        </div>
                        <div>
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Shirt Designs</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold font-mono">Gallery: {designs.length} Designs</p>
                        </div>
                    </div>
                    <button
                        onClick={openNew}
                        className="flex items-center gap-2 px-5 py-3 bg-amber-500 text-black rounded-xl text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all"
                    >
                        <Plus size={14} /> Add Design
                    </button>
                </div>

                {/* Color summary */}
                <div className="grid grid-cols-3 gap-3 mt-8 relative">
                    {COLOR_LIST.map(c => {
                        const count = designs.filter(d => d.color === c.value).length;
                        return (
                            <div key={c.value} className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center">
                                <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-widest ${c.chip}`}>
                                    {c.label}
                                </div>
                                <p className="text-3xl font-mono font-black text-white mt-2">{count}</p>
                                <p className="text-[9px] text-zinc-600 uppercase tracking-widest font-bold">Designs</p>
                            </div>
                        );
                    })}
                </div>

                {/* Sleeve summary */}
                <div className="grid grid-cols-2 gap-3 mt-3 relative">
                    {SLEEVE_LIST.map(s => {
                        const count = designs.filter(d => (d.sleeve || 'short') === s.value).length;
                        return (
                            <div key={s.value} className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center flex flex-col items-center gap-1.5">
                                <span className="text-xl">{s.icon}</span>
                                <p className="text-3xl font-mono font-black text-white">{count}</p>
                                <p className="text-[9px] text-zinc-600 uppercase tracking-widest font-bold">{s.label}</p>
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
                <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 flex-wrap gap-1">
                    {([{ value: 'all', label: 'All' }, ...COLOR_LIST] as { value: 'all' | ShirtColor; label: string }[]).map(f => (
                        <button
                            key={f.value}
                            onClick={() => setFilter(f.value as any)}
                            className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${filter === f.value ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
                <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 flex-wrap">
                    {([{ value: 'all', label: 'All Sleeves' }, ...SLEEVE_LIST] as { value: 'all' | SleeveType; label: string }[]).map(f => (
                        <button
                            key={f.value}
                            onClick={() => setSleeveFilter(f.value as any)}
                            className={`px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${sleeveFilter === f.value ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
                <div className="relative w-full md:w-64">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search designs..."
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2.5 pl-12 pr-4 text-[10px] font-black uppercase focus:border-amber-500 transition-all outline-none"
                    />
                </div>
            </div>

            {/* Design grid */}
            {filtered.length === 0 ? (
                <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-16 text-center">
                    <p className="text-zinc-600 text-xs font-black uppercase tracking-widest">No designs yet.</p>
                    <p className="text-zinc-800 text-[10px] font-bold uppercase tracking-widest mt-2">Add your first design to get started.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {filtered.map(d => (
                        <div key={d.id} className="group bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden hover:border-amber-500/30 transition-all duration-300">
                            <div className="relative aspect-square bg-zinc-900">
                                {d.image_url ? (
                                    <img src={d.image_url} alt={d.name} className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-zinc-700"><ImageIcon size={32} /></div>
                                )}
                                <div className="absolute top-3 right-3 flex gap-2">
                                    <button
                                        onClick={() => toggleEnabled(d.id)}
                                        className={`p-2 rounded-xl border transition-all ${d.is_enabled ? 'bg-black/70 text-amber-400 border-amber-500/30' : 'bg-black/70 text-zinc-500 border-zinc-700'}`}
                                        title={d.is_enabled ? 'Enabled' : 'Disabled'}
                                    >
                                        {d.is_enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                                    </button>
                                    <button
                                        onClick={() => remove(d.id)}
                                        className="p-2 rounded-xl bg-black/70 border border-zinc-700 text-zinc-400 hover:text-red-400 transition-all"
                                        title="Delete"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                                <div className="absolute bottom-3 left-3">
                                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full border text-[9px] font-black uppercase tracking-widest ${d.is_enabled ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-zinc-900 text-zinc-500 border-zinc-800'}`}>
                                        {d.is_enabled ? 'Active' : 'Hidden'}
                                    </span>
                                </div>
                            </div>
                            <div className="p-4 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-white truncate">{d.name}</p>
                                    <div className="flex items-center gap-1.5 mt-1">
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-widest ${COLOR_LIST.find(c => c.value === d.color)?.chip || ''}`}>
                                            {d.color}
                                        </span>
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-black uppercase tracking-widest bg-sky-500/10 text-sky-400 border-sky-500/30">
                                            {(d.sleeve || 'short') === 'short' ? 'Short' : 'Long'}
                                        </span>
                                    </div>
                                </div>
                                <button onClick={() => openEdit(d)} className="shrink-0 px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-[10px] font-black uppercase tracking-widest hover:border-amber-500/40 hover:text-amber-400 transition-all">
                                    Edit
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Editor */}
            {isEditorOpen && editing && (
                <div className="fixed inset-0 z-[300] flex justify-center items-center p-4">
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={() => setIsEditorOpen(false)}></div>
                    <div className="relative w-full max-w-sm bg-zinc-950 border border-zinc-900 rounded-[1.5rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">
                        <div className="p-4 border-b border-zinc-900 flex items-center justify-between bg-zinc-900/10">
                            <div className="flex items-center gap-2">
                                <Palette className="text-amber-500" size={16} />
                                <h3 className="font-display font-black uppercase tracking-tighter text-sm text-white">
                                    {designs.some(d => d.id === editing.id) ? 'Edit Design' : 'New Design'}
                                </h3>
                            </div>
                            <button onClick={() => setIsEditorOpen(false)} className="p-1.5 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-all text-zinc-400 hover:text-white">
                                <X size={14} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-3.5">
                            <div>
                                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Design Name</label>
                                <input
                                    type="text"
                                    value={editing.name}
                                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                                    placeholder="e.g. Eagle of Ra"
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-3 text-sm focus:border-amber-500 outline-none transition-all shadow-inner"
                                />
                            </div>

                            <div>
                                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Shirt Color</label>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {COLOR_LIST.map(c => (
                                        <button
                                            key={c.value}
                                            onClick={() => setEditing({ ...editing, color: c.value })}
                                            className={`p-2 rounded-lg border text-center transition-all ${editing.color === c.value ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
                                        >
                                            <span className="block text-[10px] font-black uppercase tracking-widest">{c.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Sleeve Length</label>
                                <div className="grid grid-cols-2 gap-1.5">
                                    {SLEEVE_LIST.map(s => (
                                        <button
                                            key={s.value}
                                            onClick={() => setEditing({ ...editing, sleeve: s.value })}
                                            className={`p-2 rounded-lg border text-center transition-all ${(editing.sleeve || 'short') === s.value ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
                                        >
                                            <span className="block text-[9px] font-black uppercase tracking-widest">{s.label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="text-[9px] font-black uppercase tracking-widest text-zinc-500 block mb-1.5">Design Images</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {([
                                        { key: 'front', label: 'FRONT', target: 'front', value: editing.image_url, placeholder: 'Front image URL' },
                                        { key: 'back', label: 'BACK (opt.)', target: 'back', value: editing.back_image_url || '', placeholder: 'Back image URL' }
                                    ] as { key: string; label: string; target: 'front' | 'back'; value: string; placeholder: string }[]).map(t => (
                                        <div key={t.key} className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-2">
                                            <div className="w-full h-20 bg-zinc-900 rounded-lg border border-zinc-800 flex items-center justify-center p-1.5 relative overflow-hidden group hover:border-amber-500 transition-all cursor-pointer mb-2">
                                                <input
                                                    type="file"
                                                    className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    onChange={(e) => handleUpload(e, t.target)}
                                                />
                                                {isUploading ? (
                                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-amber-500"></div>
                                                ) : t.value ? (
                                                    <img src={t.value} className="w-full h-full object-contain" />
                                                ) : (
                                                    <span className="text-[8px] font-black uppercase tracking-widest text-zinc-600 group-hover:text-amber-500">Upload</span>
                                                )}
                                            </div>
                                            <span className="text-[8px] font-black uppercase tracking-widest text-zinc-500">{t.label}</span>
                                            <input
                                                type="text"
                                                value={t.value}
                                                onChange={(e) => setEditing({ ...editing, [t.target === 'front' ? 'image_url' : 'back_image_url']: e.target.value })}
                                                placeholder={t.placeholder}
                                                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-1.5 mt-1.5 text-[9px] font-mono focus:border-amber-500 outline-none transition-all text-zinc-400"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <button
                                onClick={() => setEditing({ ...editing, is_enabled: !editing.is_enabled })}
                                className={`w-full p-2.5 rounded-lg border flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest transition-all ${editing.is_enabled ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-zinc-900 border-zinc-800 text-zinc-500'}`}
                            >
                                {editing.is_enabled ? <Eye size={12} /> : <EyeOff size={12} />}
                                {editing.is_enabled ? 'Enabled (shown to customers)' : 'Disabled (hidden from customers)'}
                            </button>
                        </div>

                        <div className="p-3 border-t border-zinc-900 bg-zinc-900/10">
                            <button
                                onClick={save}
                                className="w-full py-3 bg-amber-500 text-black rounded-lg font-black uppercase tracking-widest text-xs hover:bg-amber-400 transition-all flex items-center justify-center gap-2"
                            >
                                <Star size={14} /> Save Design
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default DesignManager;