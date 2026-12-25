import React, { useState } from 'react';
import {
    Move,
    Plus,
    Trash2,
    Edit2,
    Eye,
    EyeOff,
    Layout,
    Image as ImageIcon,
    Type,
    Settings2,
    ChevronUp,
    ChevronDown,
    Maximize2,
    Monitor,
    Smartphone,
    Save,
    Undo2,
    Redo2,
    Check,
    Palette,
    Zap,
    X
} from 'lucide-react';
import { HomepageSection } from '../../types';

interface CMSManagerProps {
    sections: HomepageSection[];
    onUpdate: (sections: HomepageSection[]) => void;
}

const SECTION_TEMPLATES: Partial<HomepageSection>[] = [
    { type: 'hero', title: 'THE ASCENSION', subtitle: 'God-tier performance.', is_enabled: true },
    { type: 'featured_grid', title: 'FEATURED ARSENAL', subtitle: 'Selected by the council.', is_enabled: true },
    { type: 'banner', title: 'LIMITED OFFER', subtitle: 'Claim your power.', is_enabled: true },
    { type: 'promo_bar', title: 'FREE SHIPPING ON ORDERS OVER $50', is_enabled: true }
];

const CMSManager: React.FC<CMSManagerProps> = ({ sections, onUpdate }) => {
    const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
    const [showPreview, setShowPreview] = useState(false);
    const [editingSection, setEditingSection] = useState<HomepageSection | null>(null);

    const handleReorder = (index: number, direction: 'up' | 'down') => {
        const newSections = [...sections];
        const newPos = direction === 'up' ? index - 1 : index + 1;
        if (newPos < 0 || newPos >= sections.length) return;

        [newSections[index], newSections[newPos]] = [newSections[newPos], newSections[index]];
        const finalized = newSections.map((s, i) => ({ ...s, sort_order: i }));
        onUpdate(finalized);
    };

    const handleToggle = (id: string) => {
        onUpdate(sections.map(s => s.id === id ? { ...s, is_enabled: !s.is_enabled } : s));
    };

    const handleDelete = (id: string) => {
        if (window.confirm('Seal this section away forever?')) {
            onUpdate(sections.filter(s => s.id !== id));
        }
    };

    const handleAddSection = (template: Partial<HomepageSection>) => {
        const newSection: HomepageSection = {
            id: crypto.randomUUID(),
            type: template.type || 'banner',
            title: template.title || 'New Section',
            subtitle: template.subtitle || '',
            content: {},
            is_enabled: true,
            sort_order: sections.length,
            settings: {
                animation_effect: 'fade' as const,
                background_color: 'black',
                padding_y: 'large'
            }
        };
        onUpdate([...sections, newSection]);
    };

    const handleSaveSection = () => {
        if (!editingSection) return;
        onUpdate(sections.map(s => s.id === editingSection.id ? editingSection : s));
        setEditingSection(null);
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 animate-in fade-in duration-500">
            {/* Left: Section Controls */}
            <div className="space-y-6">
                <div className="flex items-center justify-between bg-zinc-950/50 p-6 border border-zinc-900 rounded-3xl">
                    <div>
                        <h3 className="text-xl font-display font-black uppercase tracking-tighter">Homepage Scribe</h3>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold mt-1">Structure your legacy</p>
                    </div>
                    <div className="flex gap-2">
                        {SECTION_TEMPLATES.map(t => (
                            <button
                                key={t.type}
                                onClick={() => handleAddSection(t)}
                                className="p-2.5 bg-zinc-900 border border-zinc-800 rounded-xl hover:text-amber-500 hover:border-amber-500/30 transition-all group relative"
                                title={`Add ${t.type}`}
                            >
                                {t.type === 'hero' && <Layout size={16} />}
                                {t.type === 'banner' && <ImageIcon size={16} />}
                                {t.type === 'featured_grid' && <Layout size={16} />}
                                {t.type === 'promo_bar' && <Zap size={16} />}
                                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-black text-[8px] px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 border border-zinc-800 uppercase font-black">Add {t.type?.replace('_', ' ')}</span>
                            </button>
                        ))}
                    </div>
                </div>

                <div className="space-y-3">
                    {sections.sort((a, b) => a.sort_order - b.sort_order).map((section, index) => (
                        <div
                            key={section.id}
                            className={`flex items-center gap-4 bg-zinc-950 border p-4 rounded-2xl group transition-all ${editingSection?.id === section.id ? 'border-amber-500/50 ring-1 ring-amber-500/20' : 'border-zinc-900'
                                }`}
                        >
                            <div className="flex flex-col gap-1">
                                <button
                                    onClick={() => handleReorder(index, 'up')}
                                    disabled={index === 0}
                                    className="p-1 hover:text-amber-500 disabled:opacity-30"
                                >
                                    <ChevronUp size={16} />
                                </button>
                                <button
                                    onClick={() => handleReorder(index, 'down')}
                                    disabled={index === sections.length - 1}
                                    className="p-1 hover:text-amber-500 disabled:opacity-30"
                                >
                                    <ChevronDown size={16} />
                                </button>
                            </div>

                            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${section.is_enabled ? 'bg-amber-500/10 text-amber-500' : 'bg-zinc-900 text-zinc-700'}`}>
                                {section.type === 'hero' && <Layout size={20} />}
                                {section.type === 'banner' && <ImageIcon size={20} />}
                                {section.type === 'featured_grid' && <Layout size={20} />}
                                {section.type === 'promo_bar' && <Zap size={20} />}
                            </div>

                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-bold text-white uppercase tracking-wider truncate">
                                    {section.title || 'Untitled Section'}
                                </p>
                                <p className="text-[10px] text-zinc-500 uppercase font-black tracking-widest mt-0.5">
                                    {section.type.replace('_', ' ')}
                                </p>
                            </div>

                            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                <button
                                    onClick={() => handleToggle(section.id)}
                                    className={`p-2 rounded-lg transition-all ${section.is_enabled ? 'text-green-500 hover:bg-green-500/10' : 'text-zinc-600 hover:bg-zinc-900'}`}
                                >
                                    {section.is_enabled ? <Eye size={16} /> : <EyeOff size={16} />}
                                </button>
                                <button
                                    onClick={() => setEditingSection(section)}
                                    className="p-2 hover:bg-zinc-900 hover:text-amber-500 rounded-lg transition-all"
                                >
                                    <Edit2 size={16} />
                                </button>
                                <button
                                    onClick={() => handleDelete(section.id)}
                                    className="p-2 hover:bg-red-500/10 hover:text-red-500 rounded-lg transition-all"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>
                    ))}
                    {sections.length === 0 && (
                        <div className="p-20 text-center border-2 border-dashed border-zinc-900 rounded-3xl">
                            <Layout size={40} className="mx-auto text-zinc-800 mb-4" />
                            <p className="text-zinc-700 uppercase tracking-widest font-black text-xs">Void Architecture</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Right: Section Editor */}
            <div className="space-y-6">
                {editingSection ? (
                    <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden flex flex-col min-h-[600px] animate-in slide-in-from-right duration-500">
                        <div className="p-6 border-b border-zinc-900 flex items-center justify-between bg-zinc-900/10">
                            <div>
                                <h4 className="text-sm font-black uppercase tracking-[0.2em] text-amber-500">Architect Scribe</h4>
                                <p className="text-[9px] text-zinc-600 font-mono mt-0.5">{editingSection.type.toUpperCase()}</p>
                            </div>
                            <button onClick={() => setEditingSection(null)} className="p-2 hover:bg-zinc-900 rounded-xl"><X size={18} /></button>
                        </div>

                        <div className="p-8 flex-1 space-y-8 overflow-y-auto custom-scrollbar">
                            <div className="space-y-4">
                                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500">Content Arsenal</label>
                                <input
                                    type="text"
                                    value={editingSection.title}
                                    onChange={(e) => setEditingSection({ ...editingSection, title: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm focus:border-amber-500 outline-none transition-all font-bold"
                                    placeholder="Section Title"
                                />
                                <input
                                    type="text"
                                    value={editingSection.subtitle}
                                    onChange={(e) => setEditingSection({ ...editingSection, subtitle: e.target.value })}
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm focus:border-amber-500 outline-none transition-all text-zinc-500"
                                    placeholder="Subtitle / Hook"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-6">
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                        <Palette size={12} /> Aesthetics
                                    </label>
                                    <div className="flex gap-2">
                                        {['black', 'zinc-950', 'zinc-900'].map(bg => (
                                            <button
                                                key={bg}
                                                onClick={() => setEditingSection({ ...editingSection, settings: { ...editingSection.settings, background_color: bg } })}
                                                className={`w-8 h-8 rounded-xl border border-zinc-800 transition-all ${editingSection.settings.background_color === bg ? 'ring-2 ring-amber-500 scale-110 shadow-lg shadow-amber-500/20' : ''
                                                    } ${bg === 'black' ? 'bg-black' : bg === 'zinc-950' ? 'bg-zinc-950' : 'bg-zinc-900'}`}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-500 flex items-center gap-2">
                                        <Zap size={12} /> Inscription
                                    </label>
                                    <select
                                        value={editingSection.settings.animation_effect}
                                        onChange={(e) => setEditingSection({ ...editingSection, settings: { ...editingSection.settings, animation_effect: e.target.value as any } })}
                                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-xs uppercase font-black outline-none focus:border-amber-500"
                                    >
                                        <option value="fade">Fade In</option>
                                        <option value="slide">Slide Up</option>
                                        <option value="zoom">Zoom In</option>
                                        <option value="none">None</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="p-6 border-t border-zinc-900 bg-zinc-950/50 flex gap-4">
                            <button
                                onClick={handleSaveSection}
                                className="flex-1 py-4 bg-amber-500 text-black font-black uppercase tracking-[0.2em] text-[10px] rounded-2xl hover:scale-105 transition-all shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2"
                            >
                                <Save size={16} /> Apply Edits
                            </button>
                            <button
                                onClick={() => setEditingSection(null)}
                                className="px-6 py-4 bg-zinc-900 border border-zinc-800 text-white font-black uppercase tracking-[0.2em] text-[10px] rounded-2xl hover:bg-zinc-800 transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white/5 border border-zinc-900/50 rounded-3xl min-h-[600px] flex flex-col items-center justify-center p-12 text-center group transition-all border-dashed">
                        <Monitor size={48} className="text-zinc-800 mb-6 group-hover:text-amber-500 transition-all duration-700" />
                        <h4 className="text-xl font-display font-black uppercase text-zinc-700 group-hover:text-white transition-all">Architect Preview</h4>
                        <p className="text-[10px] text-zinc-600 uppercase tracking-[0.3em] font-black mt-2 leading-relaxed">Select a slab from the left to begin the sacred inscription, or open the grand preview.</p>
                        <button
                            onClick={() => setShowPreview(true)}
                            className="mt-8 px-10 py-4 bg-zinc-900 border border-zinc-800 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:border-amber-500 hover:bg-black transition-all shadow-xl"
                        >
                            Enter Grand Preview
                        </button>
                    </div>
                )}
            </div>

            {/* Live Preview Modal */}
            {showPreview && (
                <div className="fixed inset-0 z-[200] bg-black animate-in fade-in duration-500 flex flex-col">
                    <div className="p-4 bg-zinc-950 border-b border-zinc-900 flex items-center justify-between">
                        <div className="flex items-center gap-8">
                            <h2 className="font-display font-black text-lg tracking-tighter text-amber-500">GRAND ARCHITECT VIEW</h2>
                            <div className="flex bg-zinc-900 p-1 rounded-xl">
                                <button
                                    onClick={() => setPreviewMode('desktop')}
                                    className={`p-2 rounded-lg transition-all ${previewMode === 'desktop' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-zinc-500'}`}
                                >
                                    <Monitor size={18} />
                                </button>
                                <button
                                    onClick={() => setPreviewMode('mobile')}
                                    className={`p-2 rounded-lg transition-all ${previewMode === 'mobile' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-zinc-500'}`}
                                >
                                    <Smartphone size={18} />
                                </button>
                            </div>
                        </div>
                        <button onClick={() => setShowPreview(false)} className="px-8 py-2.5 bg-white text-black font-black uppercase tracking-widest text-[10px] rounded-xl hover:scale-105 transition-all">Close Sanctuary</button>
                    </div>
                    <div className="flex-1 bg-[#020202] flex justify-center p-8 overflow-hidden relative">
                        {/* Background effect for preview */}
                        <div className="absolute inset-0 opacity-20 pointer-events-none">
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(245,158,11,0.05),transparent)]"></div>
                        </div>

                        <div className={`transition-all duration-1000 bg-black border border-zinc-800 shadow-[0_0_100px_rgba(0,0,0,0.8)] overflow-y-auto custom-scrollbar relative z-10 ${previewMode === 'desktop' ? 'w-full h-full rounded-2xl' : 'w-[375px] h-full rounded-[60px] border-[12px] border-zinc-900 outline outline-4 outline-zinc-800/50'
                            }`}>
                            {/* Preview Navbar Mock */}
                            <div className="h-16 border-b border-zinc-900 flex items-center justify-center bg-black/50 backdrop-blur-md sticky top-0 z-20">
                                <span className="text-zinc-500 text-[10px] font-black tracking-[0.5em] uppercase">GYM PYRAMIDS</span>
                            </div>

                            <div className="contents">
                                {sections.sort((a, b) => a.sort_order - b.sort_order).filter(s => s.is_enabled).map(s => (
                                    <div
                                        key={s.id}
                                        className={`p-20 text-center border-b border-zinc-900/50 relative overflow-hidden group ${s.settings.background_color === 'black' ? 'bg-black' : s.settings.background_color === 'zinc-950' ? 'bg-zinc-950' : 'bg-zinc-900'
                                            }`}
                                    >
                                        <div className="relative z-10 animate-in fade-in slide-in-from-bottom-4 duration-1000">
                                            <span className="text-amber-500/40 text-[8px] font-black uppercase tracking-[0.4em] mb-4 block">Section: {s.type}</span>
                                            <h3 className="text-4xl lg:text-5xl font-display font-black text-white mb-6 uppercase tracking-tighter">{s.title || 'ARCHITECTING...'}</h3>
                                            <p className="text-zinc-500 uppercase tracking-[0.3em] text-xs max-w-lg mx-auto leading-relaxed">{s.subtitle}</p>

                                            <div className="mt-12 aspect-video max-w-4xl mx-auto bg-black border border-zinc-800 rounded-[2rem] flex items-center justify-center p-12 overflow-hidden group/box">
                                                <div className="absolute inset-0 bg-gradient-to-t from-black to-transparent opacity-50 group-hover/box:opacity-20 transition-all duration-1000"></div>
                                                <Layout size={40} className="text-zinc-800 group-hover/box:scale-110 group-hover/box:text-amber-500 transition-all duration-700" />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Preview Footer Mock */}
                            <div className="p-20 text-center bg-zinc-950 border-t border-zinc-900">
                                <p className="text-zinc-700 text-[9px] font-black tracking-widest uppercase mb-4">Ascend to Power</p>
                                <div className="h-[1px] w-20 bg-amber-500/20 mx-auto"></div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CMSManager;
