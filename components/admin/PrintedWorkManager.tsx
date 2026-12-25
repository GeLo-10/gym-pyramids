import React, { useEffect, useMemo, useState } from 'react';
import {
    Plus,
    Search,
    Trash2,
    Edit2,
    X,
    Save,
    Image as ImageIcon,
    Video,
    Loader2,
    Play,
    Shirt,
    Check
} from 'lucide-react';
import { PrintedWork, SiteSettings } from '../../types';
import { dbStorage } from '../../database';
import {
    MAX_PRINT_PHOTOS,
    MAX_PRINT_VIDEO_BYTES,
    listPrints,
    printPhotos,
    validatePrintPhoto,
    validatePrintVideo,
    withPrint
} from '../../lib/prints';

interface PrintedWorkManagerProps {
    settings: SiteSettings;
    onUpdate: (settings: SiteSettings) => void;
    onToast?: (msg: string) => void;
}

const emptyWork = (): PrintedWork => ({
    id: '',
    customer_name: '',
    printed_text: '',
    rating: 5,
    image_urls: [],
    video_url: undefined,
    is_enabled: true,
    created_at: ''
});

const Stars: React.FC<{ rating: number; onPick?: (n: number) => void; size?: number }> = ({ rating, onPick, size = 16 }) => (
    <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
            <button
                key={i}
                type="button"
                disabled={!onPick}
                onClick={() => onPick?.(i)}
                className={onPick ? 'cursor-pointer' : 'cursor-default'}
                title={onPick ? `${i} star${i > 1 ? 's' : ''}` : undefined}
            >
                <svg
                    width={size}
                    height={size}
                    viewBox="0 0 24 24"
                    className={i <= rating ? 'text-amber-500 fill-amber-500' : 'text-zinc-700'}
                    strokeWidth={i <= rating ? 0 : 2}
                >
                    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
            </button>
        ))}
    </div>
);

const PrintedWorkManager: React.FC<PrintedWorkManagerProps> = ({ settings, onUpdate, onToast }) => {
    const works = useMemo(() => listPrints(settings.printed_work), [settings.printed_work]);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<PrintedWork | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        setError('');
    }, [editing?.id]);

    const shown = works.filter(w =>
        w.customer_name.toLowerCase().includes(search.toLowerCase()) ||
        w.printed_text.toLowerCase().includes(search.toLowerCase())
    );

    const photos = printPhotos(editing);

    const save = () => {
        if (!editing) return;
        const name = editing.customer_name.trim();
        const text = editing.printed_text.trim();
        if (!name) { setError('Please enter the customer name.'); return; }
        if (!text) { setError('Please say what was printed on the shirt.'); return; }
        if (photos.length === 0 && !editing.video_url) {
            setError('Please add at least one photo or a video.');
            return;
        }
        setBusy(true);
        const saved = withPrint(editing);
        const exists = works.some(w => w.id === saved.id);
        const next = exists ? works.map(w => (w.id === saved.id ? saved : w)) : [saved, ...works];
        onUpdate({ ...settings, printed_work: next });
        setEditing(null);
        setBusy(false);
        onToast?.(exists ? 'PRINT UPDATED' : 'PRINT ADDED');
    };

    const remove = (id: string) => {
        onUpdate({ ...settings, printed_work: works.filter(w => w.id !== id) });
        onToast?.('PRINT REMOVED');
    };

    const toggle = (work: PrintedWork) => {
        const next = works.map(w => (w.id === work.id ? { ...w, is_enabled: !w.is_enabled } : w));
        onUpdate({ ...settings, printed_work: next });
    };

    const addPhotos = async (files: File[]) => {
        if (!editing) return;
        const room = MAX_PRINT_PHOTOS - photos.length;
        if (room <= 0) { setError(`Up to ${MAX_PRINT_PHOTOS} photos per shirt.`); return; }
        const picked = files.slice(0, room);
        for (const f of picked) {
            const problem = validatePrintPhoto(f);
            if (problem) { setError(problem); return; }
        }
        setBusy(true);
        try {
            const urls: string[] = [];
            for (const f of picked) urls.push(await dbStorage.uploadFile(f, 'prints', 'image/*'));
            setEditing({ ...editing, image_urls: [...photos, ...urls] });
            setError('');
        } catch (e: any) {
            setError(e?.message || 'That photo could not be uploaded.');
        } finally {
            setBusy(false);
        }
    };

    const addVideo = async (file: File) => {
        if (!editing) return;
        const problem = validatePrintVideo(file);
        if (problem) { setError(problem); return; }
        setBusy(true);
        try {
            const url = await dbStorage.uploadFile(file, 'prints', file.type || 'video/mp4');
            setEditing({ ...editing, video_url: url });
            setError('');
        } catch (e: any) {
            setError(e?.message || 'That video could not be uploaded.');
        } finally {
            setBusy(false);
        }
    };

    const removePhoto = (url: string) => {
        if (!editing) return;
        setEditing({ ...editing, image_urls: photos.filter(p => p !== url) });
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-display font-black uppercase tracking-tight text-white">Printed For Customers</h2>
                    <p className="text-zinc-500 text-xs mt-1">Shirts customers sent you to print on. Shown on the site under Customer Reviews, in their own section.</p>
                </div>
                <button
                    onClick={() => { setEditing(emptyWork()); }}
                    className="flex items-center gap-2 px-5 py-3 bg-amber-500 text-black font-black uppercase text-xs tracking-widest rounded-xl hover:bg-amber-400 transition-colors"
                >
                    <Plus size={16} /> Add Print
                </button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-5">
                    <p className="text-3xl font-black text-white">{works.length}</p>
                    <p className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">Pieces printed</p>
                </div>
                <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-5">
                    <p className="text-3xl font-black text-white">{works.filter(w => w.is_enabled).length}</p>
                    <p className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">Live on the site</p>
                </div>
                <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-5">
                    <p className="text-3xl font-black text-white">{works.filter(w => !!w.video_url).length}</p>
                    <p className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">With video</p>
                </div>
                <div className="bg-zinc-950 border border-zinc-900 rounded-2xl p-5">
                    <p className="text-3xl font-black text-white">{works.reduce((n, w) => n + printPhotos(w).length, 0)}</p>
                    <p className="text-[10px] uppercase tracking-widest text-zinc-500 mt-1">Photos</p>
                </div>
            </div>

            {editing && (
                <div className="bg-zinc-950 border-2 border-amber-500/30 rounded-2xl p-6 space-y-5">
                    <div className="flex items-center justify-between">
                        <h3 className="font-black uppercase tracking-widest text-sm text-amber-500">
                            {editing.id ? 'Edit print' : 'New print'}
                        </h3>
                        <button onClick={() => { setEditing(null); }} className="text-zinc-600 hover:text-white"><X size={18} /></button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-2">Customer name</label>
                            <input
                                value={editing.customer_name}
                                onChange={e => setEditing({ ...editing, customer_name: e.target.value })}
                                placeholder="e.g. Mahmoud Ali"
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:border-amber-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-2">Rating (optional)</label>
                            <div className="flex items-center gap-3 h-[46px]">
                                <Stars rating={editing.rating || 0} onPick={n => setEditing({ ...editing, rating: n })} size={22} />
                                {editing.rating && (
                                    <button onClick={() => setEditing({ ...editing, rating: undefined })} className="text-[10px] uppercase tracking-widest text-zinc-600 hover:text-white">Clear</button>
                                )}
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-2">What was printed on the shirt</label>
                        <textarea
                            value={editing.printed_text}
                            onChange={e => setEditing({ ...editing, printed_text: e.target.value })}
                            rows={3}
                            placeholder="e.g. GYM PYRAMIDS in gold on the back, and his name on the sleeve"
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white focus:border-amber-500 outline-none resize-y"
                        />
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-2">
                            Photos of the finished shirt (up to {MAX_PRINT_PHOTOS})
                        </label>
                        <div className="flex flex-wrap gap-3">
                            {photos.map((url, i) => (
                                <div key={`${url}-${i}`} className="relative w-24 h-24 rounded-xl overflow-hidden border border-zinc-800 group">
                                    <img src={url} alt="" className="w-full h-full object-cover" />
                                    <button
                                        onClick={() => removePhoto(url)}
                                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/80 text-red-400 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                                    >
                                        <X size={12} />
                                    </button>
                                    {i === 0 && (
                                        <span className="absolute bottom-0 inset-x-0 bg-black/70 text-[8px] uppercase tracking-widest text-center py-0.5">Main</span>
                                    )}
                                </div>
                            ))}
                            {photos.length < MAX_PRINT_PHOTOS && (
                                <label className="w-24 h-24 rounded-xl border-2 border-dashed border-zinc-800 flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:border-amber-500/50 transition-colors">
                                    {busy ? <Loader2 size={18} className="animate-spin text-amber-500" /> : <ImageIcon size={18} className="text-zinc-600" />}
                                    <span className="text-[8px] uppercase tracking-widest text-zinc-600">Add</span>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        multiple
                                        className="hidden"
                                        onChange={e => { addPhotos(Array.from(e.target.files || [])); e.target.value = ''; }}
                                    />
                                </label>
                            )}
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-2">
                            Or a short video (optional, up to {Math.round(MAX_PRINT_VIDEO_BYTES / 1024 / 1024)} MB)
                        </label>
                        {editing.video_url ? (
                            <div className="flex items-center gap-3 p-3 bg-zinc-900 border border-zinc-800 rounded-xl">
                                <div className="w-24 h-16 rounded-lg overflow-hidden bg-black flex items-center justify-center shrink-0">
                                    <video src={editing.video_url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[10px] uppercase tracking-widest text-emerald-400 flex items-center gap-1.5"><Check size={12} /> Video added</p>
                                    <p className="text-[10px] text-zinc-600 mt-1 truncate">{editing.video_url.split('/').pop()}</p>
                                </div>
                                <button
                                    onClick={() => setEditing({ ...editing, video_url: undefined })}
                                    className="px-3 py-2 border border-zinc-800 rounded-lg text-[10px] uppercase tracking-widest text-red-400 hover:border-red-500/50"
                                >
                                    Remove
                                </button>
                            </div>
                        ) : (
                            <label className="flex items-center justify-center gap-3 py-8 border-2 border-dashed border-zinc-800 rounded-xl cursor-pointer hover:border-amber-500/50 transition-colors">
                                {busy ? <Loader2 size={18} className="animate-spin text-amber-500" /> : <Video size={18} className="text-zinc-600" />}
                                <span className="text-[10px] uppercase tracking-widest text-zinc-500">Choose a video (MP4, WEBM)</span>
                                <input
                                    type="file"
                                    accept="video/mp4,video/webm,video/ogg"
                                    className="hidden"
                                    onChange={e => { const f = e.target.files?.[0]; if (f) addVideo(f); e.target.value = ''; }}
                                />
                            </label>
                        )}
                    </div>

                    {error && (
                        <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3">{error}</p>
                    )}

                    <div className="flex gap-3 pt-2">
                        <button
                            onClick={save}
                            disabled={busy}
                            className="flex items-center gap-2 px-5 py-3 bg-amber-500 text-black font-black uppercase text-xs tracking-widest rounded-xl hover:bg-amber-400 transition-colors disabled:opacity-50"
                        >
                            <Save size={14} /> Save
                        </button>
                        <button
                            onClick={() => { setEditing(null); }}
                            className="px-5 py-3 border border-zinc-800 rounded-xl text-zinc-400 text-xs font-bold uppercase tracking-widest hover:text-white transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            <div className="relative">
                <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600" />
                <input
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    placeholder="Search by customer or by what was printed"
                    className="w-full bg-zinc-950 border border-zinc-900 rounded-xl pl-11 pr-4 py-3 text-sm text-white focus:border-amber-500 outline-none"
                />
            </div>

            {shown.length === 0 ? (
                <div className="py-16 text-center border border-zinc-900 rounded-2xl bg-zinc-950/20">
                    <Shirt size={32} className="text-zinc-800 mx-auto mb-4 opacity-50" />
                    <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">No prints added yet.</p>
                    <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Anything you add here appears under Customer Reviews on the site.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {shown.map(w => (
                        <div key={w.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl overflow-hidden flex flex-col">
                            <div className="relative aspect-[4/3] bg-zinc-900">
                                {w.video_url && printPhotos(w).length === 0 ? (
                                    <video src={w.video_url} className="w-full h-full object-cover" muted playsInline loop autoPlay preload="metadata" />
                                ) : printPhotos(w)[0] ? (
                                    <img src={printPhotos(w)[0]} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-zinc-800"><Shirt size={28} /></div>
                                )}
                                {w.video_url && (
                                    <span className="absolute bottom-2 left-2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/75 border border-white/10 text-[9px] font-black uppercase tracking-widest text-white">
                                        <Play size={10} /> Video
                                    </span>
                                )}
                                {!w.is_enabled && (
                                    <span className="absolute top-2 right-2 px-2 py-1 rounded-full bg-black/80 text-[9px] font-black uppercase tracking-widest text-zinc-400 border border-white/10">Hidden</span>
                                )}
                                {w.rating && (
                                    <span className="absolute top-2 left-2"><Stars rating={w.rating} size={12} /></span>
                                )}
                            </div>
                            <div className="p-5 flex-1 flex flex-col">
                                <p className="font-bold uppercase tracking-wider text-sm text-white truncate">{w.customer_name}</p>
                                <p className="text-xs text-zinc-400 mt-2 leading-relaxed flex-1">{w.printed_text}</p>
                                <div className="flex items-center gap-2 mt-4 pt-4 border-t border-zinc-900">
                                    <button
                                        onClick={() => { setEditing(w); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                                        className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-zinc-400 hover:text-amber-500 transition-colors"
                                    >
                                        <Edit2 size={12} /> Edit
                                    </button>
                                    <button
                                        onClick={() => toggle(w)}
                                        className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-zinc-400 hover:text-amber-500 transition-colors"
                                    >
                                        <Check size={12} /> {w.is_enabled ? 'Hide' : 'Show'}
                                    </button>
                                    <button
                                        onClick={() => { if (window.confirm(`Remove ${w.customer_name}'s print?`)) remove(w.id); }}
                                        className="ml-auto flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-zinc-500 hover:text-red-400 transition-colors"
                                    >
                                        <Trash2 size={12} /> Remove
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default PrintedWorkManager;
