import React, { useEffect, useMemo, useState } from 'react';
import {
    Star,
    Plus,
    Search,
    Trash2,
    Edit2,
    X,
    Quote,
    Save,
    Check,
    Image as ImageIcon,
    Loader2,
    StarIcon
} from 'lucide-react';
import { Review, SiteSettings } from '../../types';
import { dbStorage } from '../../database';
import { MAX_REVIEW_PHOTOS, reviewPhotos, validateReviewPhoto, withPhotos } from '../../lib/reviews';

interface ReviewManagerProps {
    settings: SiteSettings;
    onUpdate: (settings: SiteSettings) => void;
}

const AnimatedStarCounter: React.FC<{ value: number }> = ({ value }) => {
    const [count, setCount] = useState(0);

    useEffect(() => {
        let frame: number;
        const duration = 1400;
        const start = performance.now();
        const tick = (now: number) => {
            const p = Math.min((now - start) / duration, 1);
            const eased = 1 - Math.pow(1 - p, 3);
            setCount(Math.round(eased * value));
            if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [value]);

    return <>{count}</>;
};

const Stars: React.FC<{ rating: number; size?: number }> = ({ rating, size = 16 }) => (
    <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
            <Star
                key={i}
                size={size}
                className={i <= rating ? 'text-amber-500 fill-amber-500' : 'text-zinc-700'}
                strokeWidth={i <= rating ? 0 : 2}
            />
        ))}
    </div>
);

const ReviewManager: React.FC<ReviewManagerProps> = ({ settings, onUpdate }) => {
    const reviews = settings.reviews || [];
    const [searchQuery, setSearchQuery] = useState('');
    const [editing, setEditing] = useState<Review | null>(null);
    const [isAdding, setIsAdding] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

    const filteredReviews = reviews.filter(r =>
        r.customer_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (r.comment || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const avgRating = useMemo(() => {
        if (reviews.length === 0) return 0;
        return reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length;
    }, [reviews]);

    const handleSave = () => {
        if (!editing) return;
        // Photos are tidied on the way in: no blanks, no repeats, capped at the
        // limit, and the cover written to both fields so the site and any
        // older code always agree on which photo leads.
        const saved = withPhotos(editing, reviewPhotos(editing));
        const exists = reviews.find(r => r.id === saved.id);
        const next = exists
            ? reviews.map(r => r.id === saved.id ? saved : r)
            : [...reviews, saved];
        onUpdate({ ...settings, reviews: next });
        setEditing(null);
        setIsAdding(false);
    };

    const handleDelete = (id: string) => {
        if (window.confirm('Erase this testimony from the archives?')) {
            onUpdate({ ...settings, reviews: reviews.filter(r => r.id !== id) });
        }
    };

    // Photos live on the review as a plain list, so every edit here is just
    // "make a new list" and the cover follows the first entry.
    const setPhotos = (photos: string[]) => {
        if (!editing) return;
        setEditing(withPhotos(editing, photos));
    };

    const uploadFiles = async (files: File[]) => {
        if (!editing || files.length === 0) return;
        const room = MAX_REVIEW_PHOTOS - reviewPhotos(editing).length;
        if (room <= 0) {
            alert(`A review can hold ${MAX_REVIEW_PHOTOS} photos. Remove one first to swap it.`);
            return;
        }
        const problems = files.map(validateReviewPhoto).filter(Boolean) as string[];
        if (problems.length > 0) {
            alert(problems[0]);
            return;
        }
        const wanted = files.slice(0, room);
        try {
            setIsUploading(true);
            const uploaded: string[] = [];
            for (const file of wanted) {
                uploaded.push(await dbStorage.uploadImage(file, 'reviews'));
            }
            setPhotos([...reviewPhotos(editing), ...uploaded]);
            if (files.length > room) {
                alert(`Only ${MAX_REVIEW_PHOTOS} photos fit, so the last ${files.length - room} were left out.`);
            }
        } catch (err: any) {
            alert(`Upload failed.\nError: ${err.message || 'Unknown error'}\nEnsure the 'images' bucket exists in Supabase Storage and is Public.`);
        } finally {
            setIsUploading(false);
        }
    };

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []) as File[];
        e.target.value = '';
        await uploadFiles(files);
    };

    const handlePhotoUrl = (e: React.ChangeEvent<HTMLInputElement>) => {
        const url = e.target.value.trim();
        e.target.value = '';
        if (!url) return;
        setPhotos([...reviewPhotos(editing), url]);
    };

    const startAdd = () => {
        setEditing({
            id: crypto.randomUUID(),
            customer_name: '',
            rating: 5,
            comment: '',
            product_name: '',
            image_url: undefined,
            image_urls: [],
            is_enabled: true,
            created_at: new Date().toISOString()
        });
        setIsAdding(true);
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* The Counter Hero — the "very cool" counter */}
            <div className="relative overflow-hidden rounded-3xl border border-amber-500/20 bg-gradient-to-br from-zinc-950 via-black to-amber-950/20 p-8 md:p-10">
                {/* Ambient glow decorations */}
                <div className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl"></div>
                <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-amber-500/5 blur-3xl"></div>
                <div className="absolute top-8 right-10 hidden md:block opacity-20">
                    <Quote size={120} className="text-amber-500" />
                </div>

                <div className="relative flex flex-wrap items-center justify-between gap-10">
                    <div className="text-center">
                        <p className="text-[10px] uppercase tracking-[0.5em] text-zinc-500 font-black mb-4">Sacred Testimonies</p>
                        <div className="flex items-end justify-center gap-1">
                            <span
                                className="text-7xl md:text-8xl font-display font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-amber-300 via-amber-500 to-amber-900"
                                style={{ filter: 'drop-shadow(0 0 30px rgba(245,158,11,0.35))' }}
                            >
                                <AnimatedStarCounter value={reviews.length} />
                            </span>
                            <span className="text-2xl md:text-3xl font-display font-black text-amber-500/60 mb-2">{reviews.length === 1 ? 'REVIEW' : 'REVIEWS'}</span>
                        </div>
                        <p className="text-[10px] uppercase tracking-[0.3em] text-zinc-600 font-bold mt-2">Total across the realm</p>
                    </div>

                    <div className="w-px h-20 bg-amber-500/20 hidden md:block"></div>

                    <div className="text-center">
                        <p className="text-[10px] uppercase tracking-[0.5em] text-zinc-500 font-black mb-4">Average Rating</p>
                        <div className="flex items-center justify-center gap-3">
                            <span
                                className="text-6xl md:text-7xl font-display font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-200 to-zinc-600"
                                style={{ filter: 'drop-shadow(0 0 25px rgba(255,255,255,0.15))' }}
                            >
                                <AnimatedStarCounter value={Math.round(avgRating * 10)} />
                            </span>
                            <span className="text-2xl font-display font-black text-zinc-500 mb-2">/10</span>
                        </div>
                        <div className="flex justify-center mt-3">
                            <Stars rating={Math.round(avgRating)} size={18} />
                        </div>
                        <p className="text-[10px] uppercase tracking-[0.3em] text-zinc-600 font-bold mt-2">Honor level</p>
                    </div>

                    <button
                        onClick={startAdd}
                        className="relative px-8 py-4 bg-amber-500 text-black font-black text-xs uppercase tracking-widest rounded-2xl hover:scale-105 transition-all shadow-[0_0_40px_rgba(245,158,11,0.35)] flex items-center gap-2"
                    >
                        <Plus size={16} /> Add Review
                    </button>
                </div>
            </div>

            {/* Toolbar */}
            <div className="flex items-center justify-between gap-4 bg-zinc-950/50 p-4 border border-zinc-900 rounded-2xl">
                <div className="relative flex-1 max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                    <input
                        type="text"
                        placeholder="Search reviews..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-amber-500 transition-all"
                    />
                </div>
                <span className="text-[10px] text-zinc-500 font-black uppercase tracking-widest">
                    {filteredReviews.length} of {reviews.length}
                </span>
            </div>

            {/* Reviews List */}
            {filteredReviews.length === 0 ? (
                <div className="py-24 text-center border border-zinc-900 rounded-3xl bg-zinc-950/30">
                    <Star className="w-12 h-12 text-zinc-800 mx-auto mb-4 opacity-50" />
                    <p className="text-zinc-500 font-display tracking-widest uppercase text-sm">No testimonies written yet.</p>
                    <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">Press "Add Review" to forge the first one.</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredReviews.map((review) => {
                        const photos = reviewPhotos(review);
                        return (
                        <div key={review.id} className="bg-zinc-950 border border-zinc-900 rounded-2xl p-6 flex items-start justify-between gap-6 group hover:border-amber-500/30 transition-all">
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-4 mb-3">
                                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-amber-500/30 to-amber-900/20 border border-amber-500/30 flex items-center justify-center text-amber-400 font-black uppercase">
                                        {review.customer_name.charAt(0) || '?'}
                                    </div>
                                    {photos.length > 0 && (
                                        <div className="relative flex-shrink-0">
                                            <div className="overflow-hidden rounded-xl border border-amber-500/30 w-14 h-14">
                                                <img src={photos[0]} alt="" className="w-full h-full object-cover" />
                                            </div>
                                            {photos.length > 1 && (
                                                <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-amber-500 text-black text-[9px] font-black">
                                                    +{photos.length - 1}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    <div>
                                        <div className="flex items-center gap-3">
                                            <p className="font-bold uppercase tracking-wider text-sm">{review.customer_name}</p>
                                            <Stars rating={review.rating} size={14} />
                                        </div>
                                        {review.product_name && (
                                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest">Purchased: {review.product_name}</p>
                                        )}
                                    </div>
                                </div>
                                <p className="text-sm text-zinc-400 leading-relaxed">“{review.comment}”</p>
                            </div>

                            <div className="flex flex-col items-end gap-3 flex-shrink-0">
                                <button
                                    onClick={() => onUpdate({
                                        ...settings,
                                        reviews: reviews.map(r => r.id === review.id ? { ...r, is_enabled: !r.is_enabled } : r)
                                    })}
                                    className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${review.is_enabled ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                                        }`}
                                >
                                    {review.is_enabled ? 'Visible' : 'Hidden'}
                                </button>
                                <div className="flex items-center gap-1">
                                    <button
                                        onClick={() => { setEditing(review); setIsAdding(false); }}
                                        className="p-2 hover:bg-amber-500/10 hover:text-amber-500 rounded-lg transition-all"
                                        title="Edit"
                                    >
                                        <Edit2 size={16} />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(review.id)}
                                        className="p-2 hover:bg-red-500/10 hover:text-red-500 rounded-lg transition-all"
                                        title="Delete"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                </div>
            )}

            {/* Add/Edit Sidebar */}
            {editing && (
                <div className="fixed inset-0 z-[100] flex justify-end">
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setEditing(null)}></div>
                    <div className="relative w-full max-w-lg bg-zinc-950 border-l border-zinc-900 h-full flex flex-col animate-in slide-in-from-right duration-500 shadow-2xl">
                        <div className="p-6 border-b border-zinc-900 flex items-center justify-between">
                            <div>
                                <h3 className="text-xl font-display font-black uppercase tracking-tighter">{isAdding ? 'Add Review' : 'Edit Review'}</h3>
                                <p className="text-[10px] text-zinc-500 font-mono tracking-widest mt-1">ID: {editing.id.slice(0, 8)}</p>
                            </div>
                            <button onClick={() => setEditing(null)} className="p-2 hover:bg-zinc-900 rounded-xl transition-all">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-8 space-y-8 custom-scrollbar">
                            {(() => {
                                const photos = reviewPhotos(editing);
                                return (
                            <>
                            <div>
                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-2 block">Customer Name</label>
                                <input
                                    type="text"
                                    value={editing.customer_name}
                                    onChange={(e) => setEditing({ ...editing, customer_name: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm focus:border-amber-500 outline-none transition-all font-bold uppercase"
                                    placeholder="e.g. Khaled"
                                />
                            </div>

                            <div>
                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-2 block">Rating</label>
                                <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-xl p-4">
                                    {[1, 2, 3, 4, 5].map((i) => (
                                        <button
                                            key={i}
                                            onClick={() => setEditing({ ...editing, rating: i })}
                                            className="transition-all hover:scale-110"
                                        >
                                            <Star
                                                size={28}
                                                className={`transition-all ${i <= editing.rating ? 'text-amber-500 fill-amber-500 drop-shadow-[0_0_8px_rgba(245,158,11,0.6)]' : 'text-zinc-700 hover:text-zinc-500'}`}
                                                strokeWidth={i <= editing.rating ? 0 : 2}
                                            />
                                        </button>
                                    ))}
                                    <span className="ml-auto text-2xl font-display font-black text-amber-500">{editing.rating}.0</span>
                                </div>
                            </div>

                            <div>
                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-2 block">Purchased Item (Optional)</label>
                                <input
                                    type="text"
                                    value={editing.product_name || ''}
                                    onChange={(e) => setEditing({ ...editing, product_name: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm focus:border-amber-500 outline-none transition-all"
                                    placeholder="e.g. Titan Compression Tee"
                                />
                            </div>

                            <div>
                                <div className="flex items-center justify-between ml-1 mb-2">
                                    <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">Customer Photos (Optional)</label>
                                    <span className="text-[9px] font-black uppercase tracking-widest text-zinc-600">
                                        {photos.length} / {MAX_REVIEW_PHOTOS}
                                    </span>
                                </div>
                                <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
                                    {photos.length > 0 && (
                                        <div className="grid grid-cols-3 gap-2">
                                            {photos.map((url, i) => (
                                                <div key={`${url}-${i}`} className="relative aspect-square rounded-xl overflow-hidden border border-amber-500/40 group">
                                                    <img src={url} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                                                    {i === 0 && (
                                                        <span className="absolute bottom-0 inset-x-0 py-0.5 bg-amber-500 text-black text-[7px] font-black uppercase tracking-widest text-center">
                                                            Cover
                                                        </span>
                                                    )}
                                                    <button
                                                        onClick={() => setPhotos(photos.filter((_, idx) => idx !== i))}
                                                        className="absolute top-1.5 right-1.5 p-1.5 bg-red-500/90 text-white rounded-lg hover:bg-red-500 transition-all"
                                                        title="Remove photo"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    {photos.length < MAX_REVIEW_PHOTOS && (
                                        <label className="w-full py-6 rounded-xl bg-zinc-950 border border-zinc-800 border-dashed flex flex-col items-center justify-center gap-2 hover:border-amber-500/50 hover:bg-zinc-800/50 transition-all group cursor-pointer">
                                            <input
                                                type="file"
                                                multiple
                                                className="hidden"
                                                accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                onChange={handlePhotoUpload}
                                            />
                                            {isUploading ? (
                                                <Loader2 size={20} className="text-amber-500 animate-spin" />
                                            ) : (
                                                <ImageIcon size={20} className="text-zinc-700 group-hover:text-amber-500" />
                                            )}
                                            <span className="text-[8px] text-zinc-700 group-hover:text-amber-500 font-bold uppercase">
                                                {isUploading ? 'Summoning...' : 'Add Photos'}
                                            </span>
                                            <span className="text-[7px] text-zinc-700 uppercase tracking-widest">
                                                Select several at once &middot; first one leads
                                            </span>
                                        </label>
                                    )}
                                    <input
                                        type="text"
                                        className="w-full bg-black border border-zinc-800 rounded-lg px-3 py-2 text-xs font-mono text-zinc-400 outline-none transition-all focus:border-amber-500"
                                        placeholder="...or paste an image URL and press Enter"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handlePhotoUrl(e);
                                            }
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-2 block">Testimony</label>
                                <textarea
                                    rows={5}
                                    value={editing.comment}
                                    onChange={(e) => setEditing({ ...editing, comment: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm focus:border-amber-500 outline-none transition-all leading-relaxed"
                                    placeholder="The quality is awesome..."
                                />
                            </div>

                            <button
                                onClick={() => setEditing({ ...editing, is_enabled: !editing.is_enabled })}
                                className={`w-full px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all flex items-center justify-center gap-2 ${editing.is_enabled ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                                    }`}
                            >
                                <Check size={14} /> {editing.is_enabled ? 'Visible on Site' : 'Hidden from Site'}
                            </button>
                            </>
                                );
                            })()}
                        </div>

                        <div className="p-6 border-t border-zinc-900">
                            <button
                                onClick={handleSave}
                                disabled={!editing.customer_name.trim() || !editing.comment.trim()}
                                className="w-full py-4 bg-amber-500 text-black font-black text-xs uppercase tracking-widest rounded-xl hover:scale-[1.02] transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                <Save size={16} /> {isAdding ? 'Forge Review' : 'Save Changes'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ReviewManager;