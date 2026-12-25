import React, { useState } from 'react';
import {
    Globe,
    Palette,
    Type,
    Smartphone,
    Lock,
    Search,
    CreditCard,
    Cpu,
    Zap,
    Image as ImageIcon,
    Save,
    Undo2,
    Plus,
    X
} from 'lucide-react';
import { SiteSettings, PromoBarSettings, DEFAULT_SIZE_RECOMMENDATION_SIZES } from '../../types';
import { dbStorage } from '../../database';

interface SettingsManagerProps {
    settings: SiteSettings;
    promoBar: PromoBarSettings;
    onUpdate: (settings: SiteSettings) => void;
    onUpdatePromo: (promo: PromoBarSettings) => void;
}

const SettingsManager: React.FC<SettingsManagerProps> = ({ settings, promoBar, onUpdate, onUpdatePromo }) => {
    const safeSettings = (s: SiteSettings): SiteSettings => {
        const raw: any = { ...(s || {}) };
        // Everything already stored is carried over untouched. Only the keys
        // this screen actually edits are tidied up below. Listing the keys by
        // hand instead would quietly throw away whatever else lives in the
        // settings, such as shirt_sizes, shirt_stocks and designs, which is
        // exactly how those disappeared and left the shop sold out.
        return {
            ...raw,
            brand_name: raw.brand_name || 'GYM PYRAMIDS',
            logo_url: raw.logo_url || '',
            global_size_guide_url: raw.global_size_guide_url || '',
            contact_email: raw.contact_email || '',
            currency: raw.currency || 'EGP',
            currency_symbol: raw.currency_symbol || 'EGP',
            tax_rate: typeof raw.tax_rate === 'number' ? raw.tax_rate : 0,
            shipping_fee: typeof raw.shipping_fee === 'number' ? raw.shipping_fee : 0,
            social_links: { ...(raw.social_links || {}) },
            theme: {
                primary_color: raw.theme?.primary_color || '#f59e0b',
                accent_color: raw.theme?.accent_color || '#050505',
                font_family_display: raw.theme?.font_family_display || 'Cinzel',
                font_family_sans: raw.theme?.font_family_sans || 'Outfit'
            },
            seo: {
                meta_title: raw.seo?.meta_title || '',
                meta_description: raw.seo?.meta_description || '',
                keywords: Array.isArray(raw.seo?.keywords) ? raw.seo.keywords : []
            },
            features: {
                enable_cart: raw.features?.enable_cart !== false,
                enable_registration: raw.features?.enable_registration !== false,
                enable_reviews: raw.features?.enable_reviews === true
            },
            categories: Array.isArray(raw.categories) ? raw.categories : [],
            reviews: Array.isArray(raw.reviews) ? raw.reviews : [],
            size_recommendation: (() => {
                const rr: any = raw.size_recommendation;
                if (!rr || typeof rr !== 'object') return { enabled: true, unit_label: 'kg / cm', sizes: DEFAULT_SIZE_RECOMMENDATION_SIZES };
                return {
                    enabled: (rr.enabled === false ? false : true),
                    unit_label: rr.unit_label || 'kg / cm',
                    sizes: Array.isArray(rr.sizes) && rr.sizes.length ? rr.sizes : DEFAULT_SIZE_RECOMMENDATION_SIZES
                };
            })(),
        };
    };

    const [localSettings, setLocalSettings] = useState<SiteSettings>(() => safeSettings(settings));
    const [localPromo, setLocalPromo] = useState<PromoBarSettings>(promoBar);
    const [isDirty, setIsDirty] = useState(false);
    const [isUploading, setIsUploading] = useState(false);

    const handleChange = (path: string, value: any) => {
        const newSettings = { ...localSettings };
        const keys = path.split('.');
        let current: any = newSettings;

        for (let i = 0; i < keys.length - 1; i++) {
            current = current[keys[i]];
        }
        current[keys[keys.length - 1]] = value;

        setLocalSettings(newSettings);
        setIsDirty(true);
    };

    const handlePromoChange = (updates: Partial<PromoBarSettings>) => {
        setLocalPromo({ ...localPromo, ...updates });
        setIsDirty(true);
    };

    const handleSave = () => {
        onUpdate(localSettings);
        onUpdatePromo(localPromo);
        setIsDirty(false);
    };

    const handleReset = () => {
        setLocalSettings(safeSettings(settings));
        setLocalPromo(promoBar);
        setIsDirty(false);
    };

    const getRec = () => {
        const r: any = localSettings.size_recommendation;
        if (!r || typeof r !== 'object') {
            return { enabled: true, unit_label: 'kg / cm', sizes: DEFAULT_SIZE_RECOMMENDATION_SIZES };
        }
        return {
            enabled: (r.enabled === false ? false : true),
            unit_label: r.unit_label || 'kg / cm',
            sizes: Array.isArray(r.sizes) && r.sizes.length ? r.sizes : DEFAULT_SIZE_RECOMMENDATION_SIZES
        };
    };

    const setRec = (upd: any) => {
        handleChange('size_recommendation', { ...getRec(), ...upd });
    };

    const updateRecRow = (i: number, key: string, val: string) => {
        const sizes = [...getRec().sizes];
        sizes[i] = { ...sizes[i], [key]: key === 'size' ? val : (val === '' ? 0 : Number(val)) };
        setRec({ sizes });
    };

    const addRecRow = () => {
        setRec({ sizes: [...getRec().sizes, { size: 'X', weight_min: 0, weight_max: 0, height_min: 0, height_max: 0 }] });
    };

    const removeRecRow = (i: number) => {
        setRec({ sizes: getRec().sizes.filter((_, x) => x !== i) });
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 animate-in fade-in duration-500">
            {/* Core Configuration */}
            <div className="lg:col-span-2 space-y-8">
                <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 space-y-8 shadow-2xl">
                    <div className="flex items-center gap-4 text-amber-500 border-b border-zinc-900 pb-6">
                        <Globe size={24} />
                        <div>
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter text-white">Imperial Identity</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Domain & Brand Core</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Brand Name</label>
                            <input
                                type="text"
                                value={localSettings.brand_name}
                                onChange={(e) => handleChange('brand_name', e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-bold focus:border-amber-500 outline-none transition-all shadow-inner"
                            />
                        </div>
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Currency Protocol</label>
                            <input
                                type="text"
                                value={localSettings.currency}
                                onChange={(e) => handleChange('currency', e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                            />
                        </div>
                        <div className="col-span-2 space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Divine Logo URL</label>
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={localSettings.logo_url}
                                    onChange={(e) => handleChange('logo_url', e.target.value)}
                                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-xs font-mono focus:border-amber-500 outline-none transition-all text-zinc-500 shadow-inner"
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
                                                    const url = await dbStorage.uploadImage(file, 'brand');
                                                    handleChange('logo_url', url);
                                                } catch (err) {
                                                    alert("Logo upload failed");
                                                } finally {
                                                    setIsUploading(false);
                                                }
                                            }
                                        }}
                                    />
                                    {isUploading ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-amber-500"></div> : (localSettings.logo_url ? <img src={localSettings.logo_url} className="w-full h-full object-contain" /> : <ImageIcon size={20} className="text-zinc-700 group-hover:text-amber-500" />)}
                                </div>
                            </div>
                        </div>

                        <div className="col-span-2 space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Divine Contact Oracle</label>
                            <input
                                type="email"
                                value={localSettings.contact_email || ''}
                                onChange={(e) => handleChange('contact_email', e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                                placeholder="oracle@gympyramids.com"
                            />
                        </div>

                        <div className="col-span-2 space-y-4 pt-4 border-t border-zinc-900/50">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Universal Size Guide</label>
                            <p className="text-[9px] text-zinc-600 font-bold uppercase -mt-2">Applies to all products with selectable sizes</p>
                            <div className="flex gap-4">
                                <input
                                    type="text"
                                    value={localSettings.global_size_guide_url || ''}
                                    onChange={(e) => handleChange('global_size_guide_url', e.target.value)}
                                    placeholder="Upload an image or paste URL..."
                                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-xs font-mono focus:border-amber-500 outline-none transition-all text-zinc-500 shadow-inner"
                                />
                                <div className="w-14 h-14 bg-zinc-900 rounded-2xl border border-zinc-800 flex items-center justify-center p-2 hover:border-amber-500 transition-all cursor-pointer relative overflow-hidden group shadow-inner">
                                    <input
                                        type="file"
                                        className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                        accept="image/png,image/jpeg,image/webp"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (file) {
                                                try {
                                                    setIsUploading(true);
                                                    const url = await dbStorage.uploadImage(file, 'system');
                                                    handleChange('global_size_guide_url', url);
                                                } catch (err) {
                                                    alert("Upload failed");
                                                } finally {
                                                    setIsUploading(false);
                                                }
                                            }
                                        }}
                                    />
                                    {isUploading ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-amber-500"></div> : (localSettings.global_size_guide_url ? <img src={localSettings.global_size_guide_url} className="w-full h-full object-contain" /> : <ImageIcon size={20} className="text-zinc-700 group-hover:text-amber-500" />)}
                                </div>
                            </div>
                        </div>

                        <div className="col-span-2 space-y-4 pt-4 border-t border-zinc-900/50">
                            <div className="flex items-center justify-between gap-4">
                                <div>
                                    <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Size Recommendation Calculator</label>
                                    <p className="text-[9px] text-zinc-600 font-bold uppercase mt-0.5">Customer types height &amp; weight to get their size (Compressed / Regular fit)</p>
                                </div>
                                <button
                                    onClick={() => {
                                        const cur = localSettings.size_recommendation;
                                        setRec({
                                            enabled: cur ? cur.enabled === false : true,
                                            sizes: (cur && cur.sizes && cur.sizes.length) ? cur.sizes : DEFAULT_SIZE_RECOMMENDATION_SIZES
                                        });
                                    }}
                                    className={`w-12 h-7 rounded-full border transition-all relative flex-shrink-0 ${getRec().enabled ? 'bg-amber-500 border-amber-400' : 'bg-zinc-900 border-zinc-700'}`}
                                >
                                    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${getRec().enabled ? 'left-[26px]' : 'left-0.5'}`}></span>
                                </button>
                            </div>

                            {getRec().enabled && (
                                <div className="space-y-2">
                                    {getRec().sizes.map((row, i) => (
                                        <div key={i} className="flex items-center gap-2 bg-zinc-900/60 border border-zinc-800/70 rounded-xl p-2 flex-wrap lg:flex-nowrap">
                                            <input
                                                value={row.size}
                                                onChange={(e) => updateRecRow(i, 'size', e.target.value)}
                                                className="w-12 bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-[10px] font-black uppercase text-center focus:border-amber-500 outline-none"
                                            />
                                            <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-bold uppercase whitespace-nowrap">
                                                Wt
                                                <input value={row.weight_min || ''} onChange={(e) => updateRecRow(i, 'weight_min', e.target.value)} className="w-16 bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-center focus:border-amber-500 outline-none text-zinc-300" placeholder="min" />
                                                -
                                                <input value={row.weight_max || ''} onChange={(e) => updateRecRow(i, 'weight_max', e.target.value)} className="w-16 bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-center focus:border-amber-500 outline-none text-zinc-300" placeholder="max" />
                                                kg
                                            </div>
                                            <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-bold uppercase whitespace-nowrap">
                                                Ht
                                                <input value={row.height_min || ''} onChange={(e) => updateRecRow(i, 'height_min', e.target.value)} className="w-14 bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-center focus:border-amber-500 outline-none text-zinc-300" placeholder="min" />
                                                -
                                                <input value={row.height_max || ''} onChange={(e) => updateRecRow(i, 'height_max', e.target.value)} className="w-14 bg-zinc-900 border border-zinc-800 rounded-lg p-2 text-center focus:border-amber-500 outline-none text-zinc-300" placeholder="max" />
                                                cm
                                            </div>
                                            <button onClick={() => removeRecRow(i)} className="p-1.5 text-zinc-600 hover:text-red-400 transition-all">
                                                <X size={14} />
                                            </button>
                                        </div>
                                    ))}
                                    <button onClick={addRecRow} className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-amber-500 hover:text-amber-400 transition-all">
                                        <Plus size={14} /> Add size row
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </section>

                {/* Promo Bar (Tape) Protocol */}
                <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 space-y-8 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-zinc-900 pb-6">
                        <div className="flex items-center gap-4 text-amber-500">
                            <Zap size={24} />
                            <div>
                                <h3 className="text-xl font-display font-black uppercase tracking-tighter text-white">Promo Tape Protocol</h3>
                                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Top-level announcement bar</p>
                            </div>
                        </div>
                        <ToggleItem
                            label=""
                            description=""
                            checked={localPromo.is_enabled}
                            onChange={(val) => handlePromoChange({ is_enabled: val })}
                        />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="col-span-2 space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Ancient Message (Tape Text)</label>
                            <input
                                type="text"
                                value={localPromo.message_text}
                                onChange={(e) => handlePromoChange({ message_text: e.target.value })}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-bold focus:border-amber-500 outline-none transition-all shadow-inner"
                                placeholder="WELCOME TO THE PYRAMID..."
                            />
                        </div>
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Sacrificial Code (Optional)</label>
                            <input
                                type="text"
                                value={localPromo.discount_code || ''}
                                onChange={(e) => handlePromoChange({ discount_code: e.target.value })}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm font-mono focus:border-amber-500 outline-none transition-all shadow-inner"
                                placeholder="ANCIENT20"
                            />
                        </div>
                        <div className="space-y-4">
                            <label className="text-[10px] font-black uppercase tracking-widest text-zinc-500">Tape Speed</label>
                            <input
                                type="range"
                                min="5"
                                max="50"
                                value={localPromo.scroll_speed}
                                onChange={(e) => handlePromoChange({ scroll_speed: parseInt(e.target.value) })}
                                className="w-full accent-amber-500"
                            />
                        </div>
                        <div className="col-span-2 grid grid-cols-2 gap-4">
                            <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Void Fill</span>
                                <input
                                    type="color"
                                    value={localPromo.background_color}
                                    onChange={(e) => handlePromoChange({ background_color: e.target.value })}
                                    className="w-10 h-8 bg-transparent border-none cursor-pointer"
                                />
                            </div>
                            <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                                <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Inscription Tint</span>
                                <input
                                    type="color"
                                    value={localPromo.text_color}
                                    onChange={(e) => handlePromoChange({ text_color: e.target.value })}
                                    className="w-10 h-8 bg-transparent border-none cursor-pointer"
                                />
                            </div>
                        </div>
                    </div>
                </section>

                <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 space-y-8 shadow-2xl">
                    <div className="flex items-center gap-4 text-amber-500 border-b border-zinc-900 pb-6">
                        <Cpu size={24} />
                        <div>
                            <h3 className="text-xl font-display font-black uppercase tracking-tighter text-white">System Protocol</h3>
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">Global Feature Controls</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8">
                        <ToggleItem
                            label="Global Cart Registry"
                            description="Enable/Disable shopping logic."
                            checked={localSettings.features.enable_cart}
                            onChange={(val) => handleChange('features.enable_cart', val)}
                        />
                        <ToggleItem
                            label="Titans Inscription"
                            description="Allow new user registrations."
                            checked={localSettings.features.enable_registration}
                            onChange={(val) => handleChange('features.enable_registration', val)}
                        />
                        <ToggleItem
                            label="Ritual Reviews"
                            description="Display product testimonials."
                            checked={localSettings.features.enable_reviews}
                            onChange={(val) => handleChange('features.enable_reviews', val)}
                        />
                    </div>
                </section>
            </div>

            {/* Aesthetics & SEO Sidebar */}
            <div className="space-y-8">
                <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 space-y-8 shadow-2xl">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Divine SEO</h4>
                    <div className="space-y-6">
                        <div className="space-y-3">
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black ml-1">Title Oracle</p>
                            <input
                                type="text"
                                value={localSettings.seo.meta_title}
                                onChange={(e) => handleChange('seo.meta_title', e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-[10px] font-bold outline-none focus:border-amber-500 transition-all"
                            />
                        </div>
                        <div className="space-y-3">
                            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black ml-1">Meta Prophecy</p>
                            <textarea
                                value={localSettings.seo.meta_description}
                                onChange={(e) => handleChange('seo.meta_description', e.target.value)}
                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-[10px] min-h-[100px] outline-none focus:border-amber-500 transition-all"
                            />
                        </div>
                    </div>
                </section>

                <section className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 space-y-8 shadow-2xl">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Aesthetic Core</h4>
                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Primary Aura</span>
                            <div
                                className="w-8 h-8 rounded-lg border border-white/20"
                                style={{ backgroundColor: localSettings.theme.primary_color }}
                            ></div>
                        </div>
                        <div className="flex items-center justify-between p-4 bg-zinc-900 rounded-2xl border border-zinc-800">
                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400">Void Theme</span>
                            <div
                                className="w-8 h-8 rounded-lg border border-white/20"
                                style={{ backgroundColor: localSettings.theme.accent_color }}
                            ></div>
                        </div>
                    </div>

                    <div className="space-y-6 pt-6 border-t border-zinc-900">
                        <div className="flex items-center justify-between">
                            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-amber-500">Store Categories</h4>
                            <button
                                onClick={() => {
                                    const cat = prompt("Enter new category name:");
                                    if (cat && cat.trim() !== '') {
                                        handleChange('categories', [...(localSettings.categories || []), cat.trim()]);
                                    }
                                }}
                                className="text-[9px] font-black uppercase tracking-widest text-amber-500 hover:text-white transition-colors flex items-center gap-1"
                            >
                                <Plus size={12} /> Add Category
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {(localSettings.categories || []).map((cat, idx) => (
                                <div key={idx} className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg group hover:border-amber-500/30 transition-all">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-zinc-300">{cat}</span>
                                    <button
                                        onClick={() => {
                                            if (window.confirm(`Remove category "${cat}"?`)) {
                                                handleChange('categories', localSettings.categories.filter((_, i) => i !== idx));
                                            }
                                        }}
                                        className="text-zinc-600 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                    >
                                        <X size={12} />
                                    </button>
                                </div>
                            ))}
                            {(!localSettings.categories || localSettings.categories.length === 0) && (
                                <p className="text-[10px] font-black uppercase tracking-widest text-zinc-600">No categories defined.</p>
                            )}
                        </div>
                    </div>

                    <div className="space-y-3 pt-4 border-t border-zinc-900">
                        <button
                            onClick={handleSave}
                            disabled={!isDirty}
                            className={`w-full py-4 font-black uppercase tracking-[0.2em] text-[10px] rounded-2xl transition-all flex items-center justify-center gap-2 ${isDirty ? 'bg-amber-500 text-black hover:scale-105 shadow-xl shadow-amber-500/20' : 'bg-zinc-900 text-zinc-700 cursor-not-allowed border border-zinc-800'
                                }`}
                        >
                            <Save size={14} /> Commit Changes
                        </button>
                        {isDirty && (
                            <button
                                onClick={handleReset}
                                className="w-full py-3 bg-zinc-900 border border-zinc-800 text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-2xl hover:bg-zinc-800 transition-all flex items-center justify-center gap-2"
                            >
                                <Undo2 size={12} /> Discard Ritual
                            </button>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
};

const ToggleItem = ({ label, description, checked, onChange }: { label: string, description: string, checked: boolean, onChange: (val: boolean) => void }) => (
    <div className="flex items-center justify-between group cursor-pointer" onClick={() => onChange(!checked)}>
        <div className="flex-1">
            <p className="text-xs font-bold text-white uppercase tracking-wider">{label}</p>
            <p className="text-[10px] text-zinc-600 mt-1 uppercase font-black">{description}</p>
        </div>
        <div className={`w-12 h-6 rounded-full p-1 transition-all duration-300 flex items-center ${checked ? 'bg-amber-500' : 'bg-zinc-800'}`}>
            <div className={`w-4 h-4 rounded-full shadow-lg transition-all duration-300 ${checked ? 'translate-x-6 bg-black' : 'translate-x-0 bg-zinc-600'}`}></div>
        </div>
    </div>
);

export default SettingsManager;
