import React, { useState } from 'react';
import {
    Plus,
    Search,
    Filter,
    MoreVertical,
    Edit2,
    Copy,
    Trash2,
    Package,
    Image as ImageIcon,
    Settings2,
    Check,
    X,
    ChevronDown,
    ChevronUp,
    LayoutGrid,
    List,
    AlertCircle,
    Save,
    Tag,
    TrendingUp,
    Upload
} from 'lucide-react';
import { Product, ProductVariant, ProductMedia, SiteSettings } from '../../types';
import { dbStorage } from '../../database';
import { totalShirtStock, productSleeve } from '../../lib/shirtStock';

const COLOR_HEX: Record<string, string> = {
    red: '#e11d48', black: '#111111', white: '#ffffff', blue: '#3b82f6', green: '#22c55e',
    yellow: '#eab308', orange: '#f97316', purple: '#a855f7', pink: '#ec4899', brown: '#8b5a2b',
    grey: '#6b7280', gray: '#6b7280', gold: '#d4af37', silver: '#c0c0c0', navy: '#1e3a8a',
    teal: '#14b8a6', cyan: '#06b6d4', maroon: '#800000', beige: '#f5f5dc', cream: '#fffdd0'
};
function resolveColor(color: string): string {
    const lower = color.trim().toLowerCase();
    if (COLOR_HEX[lower]) return COLOR_HEX[lower];
    if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(lower)) return lower;
    return color.trim();
}

interface ProductManagerProps {
    products: Product[];
    categories: string[];
    settings?: SiteSettings;
    onUpdate: (products: Product[]) => void;
    onUpdateSettings?: (settings: SiteSettings) => void;
}

const ProductManager: React.FC<ProductManagerProps> = ({ products, categories, settings, onUpdate, onUpdateSettings }) => {
    const [viewMode, setViewMode] = useState<'grid' | 'table'>('table');
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const filteredProducts = products.filter(p =>
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleClone = (product: Product) => {
        const copy: Product = {
            ...product,
            id: crypto.randomUUID(),
            name: `${product.name} (Copy)`,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        onUpdate([...products, copy]);
    };

    const handleDelete = (id: string) => {
        if (window.confirm('Strike this product from the archives?')) {
            onUpdate(products.filter(p => p.id !== id));
        }
    };

    const handleAddProduct = () => {
        const newProduct: Product = {
            id: crypto.randomUUID(),
            name: 'New Arsenal Item',
            price: 0,
            description: '',
            image: 'https://images.unsplash.com/photo-1584733660126-66270e5f2998?auto=format&fit=crop&q=80&w=800',
            category: 'Uncategorized',
            variants: [],
            media: [],
            tags: [],
            is_featured: false,
            is_new: true,
            is_on_sale: false,
            is_enabled: true,
            is_out_of_stock: false,
            type: 'physical',
            stock_quantity: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        setEditingProduct(newProduct);
    };

    const handleSaveProduct = async () => {
        if (!editingProduct) return;

        try {
            setIsSaving(true);
            const exists = products.find(p => p.id === editingProduct.id);
            const updatedProduct = { ...editingProduct, updated_at: new Date().toISOString() };

            if (exists) {
                await onUpdate(products.map(p => p.id === editingProduct.id ? updatedProduct : p));
            } else {
                await onUpdate([...products, updatedProduct]);
            }
            setEditingProduct(null);
        } finally {
            setIsSaving(false);
        }
    };

    const addVariant = () => {
        if (!editingProduct) return;
        const newVariant: ProductVariant = {
            id: crypto.randomUUID(),
            name: 'New Variant',
            sku: `SKU-${Math.random().toString(36).substring(7).toUpperCase()}`,
            price_override: undefined,
            stock_quantity: 0,
            attributes: {}
        };
        const updated = {
            ...editingProduct,
            variants: [...(editingProduct.variants || []), newVariant]
        };
        setEditingProduct(syncStock(updated));
    };

    const removeVariant = (id: string) => {
        if (!editingProduct) return;
        const updated = {
            ...editingProduct,
            variants: (editingProduct.variants || []).filter(v => v.id !== id)
        };
        setEditingProduct(syncStock(updated));
    };

    const syncStock = (p: Product): Product => {
        let total = 0;
        if (p.colors && p.colors.length > 0 && p.color_size_stocks && Object.keys(p.color_size_stocks).length > 0) {
            total = Object.values(p.color_size_stocks).reduce((acc, c) => acc + Object.values(c || {}).reduce((a, b) => a + (b || 0), 0), 0);
        } else if (p.colors && p.colors.length > 0 && p.color_stocks && Object.keys(p.color_stocks).length > 0) {
            total = Object.values(p.color_stocks).reduce((acc, s) => acc + (s || 0), 0);
        } else if (p.variants && p.variants.length > 0) {
            total = p.variants.reduce((acc, v) => acc + (v.stock_quantity || 0), 0);
        } else if (p.sizes && p.sizes.length > 0 && p.size_stocks) {
            total = Object.values(p.size_stocks).reduce((acc, s) => acc + (s || 0), 0);
        } else {
            total = p.stock_quantity || 0;
        }
        return { ...p, stock_quantity: total, is_out_of_stock: total <= 0 };
    };

    const updateVariant = (id: string, updates: Partial<ProductVariant>) => {
        if (!editingProduct) return;
        const newVariants = editingProduct.variants.map(v => v.id === id ? { ...v, ...updates } : v);
        setEditingProduct(syncStock({
            ...editingProduct,
            variants: newVariants
        }));
    };

    const [isUploading, setIsUploading] = useState(false);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'main' | 'media' | 'color', colorKey?: string) => {
        const file = e.target.files?.[0];
        if (!file || !editingProduct) return;

        // Check file types
        const validTypes = ['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            alert('Divine artifacts must be JPG, PNG, WEBP or SVG format.');
            return;
        }

        try {
            setIsUploading(true);
            const publicUrl = await dbStorage.uploadImage(file, 'products');
            
            if (target === 'main') {
                setEditingProduct({ ...editingProduct, image: publicUrl });
            } else if (target === 'color' && colorKey) {
                const current = editingProduct.color_images?.[colorKey];
                const list = Array.isArray(current) ? current : (current ? [current] : []);
                setEditingProduct({
                    ...editingProduct,
                    color_images: {
                        ...(editingProduct.color_images || {}),
                        [colorKey]: [...list, publicUrl]
                    }
                });
            } else {
                const newMedia: ProductMedia = {
                    id: crypto.randomUUID(),
                    url: publicUrl,
                    type: 'image',
                    sort_order: (editingProduct.media ? editingProduct.media.length : 0)
                };
                setEditingProduct({
                    ...editingProduct,
                    media: [...(editingProduct.media || []), newMedia]
                });
            }
        } catch (err: any) {
            console.error("Upload failed:", err);
            const msg = err.message || "Unknown error";
            alert(`The heavens rejected this asset.\nError: ${msg}\nEnsure the 'images' bucket exists in your Supabase Storage and is set to Public.`);
        } finally {
            setIsUploading(false);
            if (e.target) e.target.value = '';
        }
    };

    const setAsMain = (url: string) => {
        if (!editingProduct) return;
        const currentMain = editingProduct.image;
        // Optional: Move current main to gallery if it's not already there? 
        // For now, just swap the main URL
        setEditingProduct({ ...editingProduct, image: url });
    };

    const updateColorImages = (color: string, list: string[]) => {
        if (!editingProduct) return;
        setEditingProduct({
            ...editingProduct,
            color_images: {
                ...(editingProduct.color_images || {}),
                [color]: list
            }
        });
    };

    const getColorImageList = (color: string): string[] => {
        const raw = editingProduct?.color_images?.[color];
        return Array.isArray(raw) ? raw : (raw ? [raw] : []);
    };

    const handleColorImageAppend = async (e: React.ChangeEvent<HTMLInputElement>, color: string) => {
        const file = e.target.files?.[0];
        if (!file || !editingProduct) return;
        const validTypes = ['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            alert('Divine artifacts must be JPG, PNG, WEBP or SVG format.');
            return;
        }
        try {
            setIsUploading(true);
            const publicUrl = await dbStorage.uploadImage(file, 'products');
            updateColorImages(color, [...getColorImageList(color), publicUrl]);
        } catch (err: any) {
            console.error("Upload failed:", err);
            const msg = err.message || "Unknown error";
            alert(`The heavens rejected this asset.\nError: ${msg}\nEnsure the 'images' bucket exists in your Supabase Storage and is set to Public.`);
        } finally {
            setIsUploading(false);
            if (e.target) e.target.value = '';
        }
    };

    const handleColorImageReplace = async (e: React.ChangeEvent<HTMLInputElement>, color: string, idx: number) => {
        const file = e.target.files?.[0];
        if (!file || !editingProduct) return;
        const validTypes = ['image/jpeg', 'image/png', 'image/svg+xml', 'image/webp'];
        if (!validTypes.includes(file.type)) {
            alert('Divine artifacts must be JPG, PNG, WEBP or SVG format.');
            return;
        }
        try {
            setIsUploading(true);
            const publicUrl = await dbStorage.uploadImage(file, 'products');
            const list = [...getColorImageList(color)];
            list[idx] = publicUrl;
            updateColorImages(color, list);
        } catch (err: any) {
            console.error("Upload failed:", err);
            const msg = err.message || "Unknown error";
            alert(`The heavens rejected this asset.\nError: ${msg}\nEnsure the 'images' bucket exists in your Supabase Storage and is set to Public.`);
        } finally {
            setIsUploading(false);
            if (e.target) e.target.value = '';
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-zinc-950/50 p-4 border border-zinc-900 rounded-2xl">
                <div className="flex items-center gap-4 flex-1">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                        <input
                            type="text"
                            placeholder="Filter products..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 rounded-xl py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-amber-500 transition-all"
                        />
                    </div>
                    <button className="flex items-center gap-2 px-4 py-2 bg-zinc-900 border border-zinc-800 rounded-xl text-xs font-bold uppercase tracking-widest hover:border-zinc-700 transition-all">
                        <Filter size={14} /> Filter
                    </button>
                </div>
                <div className="flex items-center gap-2">
                    <div className="bg-zinc-900 p-1 rounded-xl border border-zinc-800 flex">
                        <button
                            onClick={() => setViewMode('table')}
                            className={`p-2 rounded-lg transition-all ${viewMode === 'table' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                        >
                            <List size={16} />
                        </button>
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`p-2 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-amber-500 text-black' : 'text-zinc-500 hover:text-white'}`}
                        >
                            <LayoutGrid size={16} />
                        </button>
                    </div>
                    <button
                        onClick={handleAddProduct}
                        className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 text-black font-black text-xs uppercase tracking-widest rounded-xl hover:scale-105 transition-all shadow-lg shadow-amber-500/20"
                    >
                        <Plus size={16} /> Add Product
                    </button>
                </div>
            </div>

            {/* List/Grid */}
            {viewMode === 'table' ? (
                <div className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-zinc-900 bg-zinc-900/20">
                                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Product</th>
                                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Category</th>
<th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Price</th>
<th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Stock</th>
<th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Sold</th>
<th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Status</th>
                                <th className="p-5 text-[10px] font-black uppercase tracking-widest text-zinc-500">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredProducts.map(product => (
                                <tr key={product.id} className="border-b border-zinc-900 hover:bg-zinc-900/10 transition-colors group">
                                    <td className="p-5">
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden relative">
                                                <img src={product.image} className="w-full h-full object-cover" alt="" />
                                                {product.media && product.media.length > 0 && (
                                                    <div className="absolute top-1 right-1 bg-black/60 backdrop-blur-sm rounded-md px-1 py-0.5 text-[8px] font-black text-amber-500">
                                                        +{product.media.length}
                                                    </div>
                                                )}
                                            </div>
                                            <div>
                                                <p className="font-bold text-sm uppercase tracking-wider">{product.name}</p>
                                                <p className="text-[10px] text-zinc-500 font-mono tracking-tighter">{product.id.slice(0, 8)}...</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="p-5">
                                        <span className="px-3 py-1 bg-zinc-900 border border-zinc-800 rounded-full text-[10px] font-black uppercase tracking-widest text-zinc-400">
                                            {product.category}
                                        </span>
                                    </td>
                                    <td className="p-5 font-mono text-sm">
                                        {product.sale_price && product.sale_price > 0 ? (
                                            <div className="flex flex-col">
                                                <span className="text-amber-500 font-bold">EGP {product.sale_price.toFixed(2)}</span>
                                                <span className="text-zinc-500 text-[10px] line-through">EGP {product.price.toFixed(2)}</span>
                                            </div>
                                        ) : (
                                            <span className="text-amber-500/80">EGP {product.price ? product.price.toFixed(2) : '0.00'}</span>
                                        )}
                                    </td>
                                    <td className="p-5">
                                        <div className="flex flex-col gap-1">
                                            <div className="flex items-center gap-2">
                                                <div className={`w-1.5 h-1.5 rounded-full ${getStockColor(product, settings)}`}></div>
                                                <span className="text-xs font-bold">{getTotalStock(product, settings)} Unit(s)</span>
                                            </div>
                                            <p className="text-[9px] text-zinc-600 uppercase font-black">{product.variants ? product.variants.length : 0} Variant(s)</p>
                                        </div>
                                    </td>
                                    <td className="p-5">
                                        <span className="text-xs font-bold text-amber-500">{product.units_sold || 0} sold</span>
                                    </td>
                                    <td className="p-5">
                                        {product.is_enabled ? (
                                            <span className="text-[10px] font-black uppercase tracking-widest text-green-500 flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-full bg-green-500"></span> Active
                                            </span>
                                        ) : (
                                            <span className="text-[10px] font-black uppercase tracking-widest text-zinc-500 flex items-center gap-1.5">
                                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-700"></span> Draft
                                            </span>
                                        )}
                                    </td>
                                    <td className="p-5">
                                        <div className="flex items-center gap-1">
                                            <button
                                                onClick={() => setEditingProduct(product)}
                                                className="p-2 hover:bg-amber-500/10 hover:text-amber-500 rounded-lg transition-all"
                                                title="Edit"
                                            >
                                                <Edit2 size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleClone(product)}
                                                className="p-2 hover:bg-blue-500/10 hover:text-blue-500 rounded-lg transition-all"
                                                title="Clone"
                                            >
                                                <Copy size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(product.id)}
                                                className="p-2 hover:bg-red-500/10 hover:text-red-500 rounded-lg transition-all"
                                                title="Delete"
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {filteredProducts.map(product => (
                        <div key={product.id} className="bg-zinc-950 border border-zinc-900 rounded-3xl overflow-hidden group hover:border-amber-500/50 transition-all">
                            <div className="aspect-[4/3] relative overflow-hidden bg-zinc-900">
                                <img src={product.image} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" alt="" />
                                <div className="absolute top-4 right-4 flex gap-2">
                                    <button
                                        onClick={() => setEditingProduct(product)}
                                        className="p-2 bg-black/60 backdrop-blur-md rounded-xl text-white hover:text-amber-500 transition-all"
                                    >
                                        <Edit2 size={14} />
                                    </button>
                                </div>
                            </div>
                            <div className="p-6">
                                <span className="text-[9px] font-black text-amber-500/60 uppercase tracking-widest mb-1 block">{product.category}</span>
                                <h4 className="text-sm font-bold text-white uppercase tracking-wider mb-4 truncate">{product.name}</h4>
                                <div className="flex items-center justify-between">
                                    <div className="flex flex-col">
                                        {product.sale_price && product.sale_price > 0 ? (
                                            <>
                                                <p className="text-lg font-mono font-black text-amber-500">EGP {product.sale_price.toFixed(2)}</p>
                                                <p className="text-[10px] font-mono text-zinc-500 line-through">EGP {product.price.toFixed(2)}</p>
                                            </>
                                        ) : (
                                            <p className="text-lg font-mono font-black text-white">EGP {product.price ? product.price.toFixed(2) : '0.00'}</p>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className={`w-2 h-2 rounded-full ${getStockColor(product, settings)}`}></div>
                                        <span className="text-[10px] font-black text-zinc-500 uppercase">{getTotalStock(product, settings)} IN STOCK</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Product Edit Sidebar */}
            {editingProduct && (
                <div className="fixed inset-0 z-[100] flex justify-end">
                    <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setEditingProduct(null)}></div>
                    <div className="relative w-full max-w-2xl bg-zinc-950 border-l border-zinc-900 h-full flex flex-col animate-in slide-in-from-right duration-500 shadow-2xl">
                        <div className="p-6 border-b border-zinc-900 flex items-center justify-between">
                            <div>
                                <h3 className="text-xl font-display font-black uppercase tracking-tighter">
                                    {products.find(p => p.id === editingProduct.id) ? 'Edit Product' : 'Add Product'}
                                </h3>
                                <p className="text-[10px] text-zinc-500 font-mono tracking-widest mt-1">ID: {editingProduct.id}</p>
                            </div>
                            <button onClick={() => setEditingProduct(null)} className="p-2 hover:bg-zinc-900 rounded-xl transition-all">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-8 space-y-10 custom-scrollbar">
                            <div className="space-y-8">
                                <section className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Basic Arsenal</label>
                                        <button
                                            onClick={() => setEditingProduct({ ...editingProduct, is_enabled: !editingProduct.is_enabled })}
                                            className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${editingProduct.is_enabled ? 'bg-green-500/10 text-green-500 border-green-500/20' : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                                                }`}
                                        >
                                            {editingProduct.is_enabled ? 'Enabled' : 'Draft'}
                                        </button>
                                        <button
                                            onClick={() => setEditingProduct({ ...editingProduct, is_out_of_stock: !editingProduct.is_out_of_stock })}
                                            className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${editingProduct.is_out_of_stock ? 'bg-red-500/10 text-red-500 border-red-500/20' : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                                                }`}
                                        >
                                            {editingProduct.is_out_of_stock ? 'Out of Stock' : 'In Stock'}
                                        </button>
                                        <button
                                            onClick={() => setEditingProduct({ ...editingProduct, allows_design: !editingProduct.allows_design })}
                                            className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${editingProduct.allows_design ? 'bg-pink-500/10 text-pink-400 border-pink-500/30' : 'bg-zinc-900 text-zinc-500 border-zinc-800'
                                                }`}
                                        >
                                            {editingProduct.allows_design ? 'Design ON' : 'Design OFF'}
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="col-span-2">
                                            <input
                                                type="text"
                                                value={editingProduct.name}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm focus:border-amber-500 outline-none transition-all font-bold"
                                                placeholder="Product Name"
                                            />
                                        </div>
                                        {editingProduct.allows_design && (
                                        <div className="col-span-2">
                                            <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-1 block">Shirt Color (for Choose Design)</label>
                                            <div className="flex gap-2">
                                                {([{ value: 'none', label: 'No Color', chip: 'bg-zinc-900 text-zinc-500 border-zinc-800' }, { value: 'red', label: 'Red', chip: 'bg-red-500/20 text-red-400 border-red-500/30' }, { value: 'black', label: 'Black', chip: 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30' }, { value: 'white', label: 'White', chip: 'bg-white/10 text-zinc-200 border-white/30' }] as { value: string; label: string; chip: string }[]).map(c => {
                                                    const active = (editingProduct.tags || []).find(t => ['red', 'black', 'white'].includes(t.toLowerCase()))?.toLowerCase();
                                                    const isActive = c.value === 'none' ? !active : active === c.value;
                                                    return (
                                                        <button
                                                            key={c.value}
                                                            onClick={() => {
                                                                const others = (editingProduct.tags || []).filter(t => !['red', 'black', 'white'].includes(t.toLowerCase()));
                                                                setEditingProduct({ ...editingProduct, tags: c.value === 'none' ? others : [...others, c.value] });
                                                            }}
                                                            className={`flex-1 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${isActive ? 'border-amber-500 bg-amber-500/10 text-amber-400' : c.chip}`}
                                                        >
                                                            {c.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        )}
                                        <div className="col-span-2">
                                            <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-1 block">Sleeve Length</label>
                                            <div className="flex gap-2">
                                                {([{ value: 'none', label: 'No Sleeve' }, { value: 'short-sleeve', label: 'Short Sleeves' }, { value: 'long-sleeve', label: 'Long Sleeves' }] as { value: string; label: string }[]).map(s => {
                                                    const activeSleeve = (editingProduct.tags || []).find(t => ['short-sleeve', 'long-sleeve'].includes(t.toLowerCase()))?.toLowerCase();
                                                    const isActive = s.value === 'none' ? !activeSleeve : activeSleeve === s.value;
                                                    return (
                                                        <button
                                                            key={s.value}
                                                            onClick={() => {
                                                                const others = (editingProduct.tags || []).filter(t => !['short-sleeve', 'long-sleeve'].includes(t.toLowerCase()));
                                                                setEditingProduct({ ...editingProduct, tags: s.value === 'none' ? others : [...others, s.value] });
                                                            }}
                                                            className={`flex-1 py-2.5 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all ${isActive ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'bg-sky-500/10 text-sky-400 border-sky-500/30'}`}
                                                        >
                                                            {s.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-1 block">Regular Price</label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500 font-mono text-xs">EGP</span>
                                                <input
                                                    type="number"
                                                    value={editingProduct.price}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })}
                                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-20 text-sm focus:border-amber-500 outline-none transition-all font-mono"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-1 block">Sale Price (Optional)</label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-500 font-mono text-xs">EGP</span>
                                                <input
                                                    type="number"
                                                    value={editingProduct.sale_price || ''}
                                                    onChange={(e) => {
                                                        const val = parseFloat(e.target.value);
                                                        setEditingProduct({
                                                            ...editingProduct,
                                                            sale_price: val > 0 ? val : undefined,
                                                            is_on_sale: val > 0
                                                        });
                                                    }}
                                                    className="w-full bg-zinc-900 border border-amber-500/20 rounded-xl p-4 pl-20 text-sm focus:border-amber-500 outline-none transition-all font-mono text-amber-500"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex items-center justify-between mb-1 ml-1">
                                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest block">Category</label>
                                                <button
                                                    onClick={() => setIsCategoryModalOpen(true)}
                                                    className="text-[9px] text-amber-500 hover:text-white font-black uppercase tracking-widest transition-colors"
                                                >
                                                    Manage Categories
                                                </button>
                                            </div>
                                            <div className="relative">
                                                <Tag className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                                                <select
                                                    value={editingProduct.category}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all uppercase font-black tracking-widest text-zinc-400 appearance-none"
                                                >
                                                    <option value="Uncategorized">Uncategorized</option>
                                                    <option value="Best Sellers">Best Sellers</option>
                                                    <option value="New Arrivals">New Arrivals</option>
                                                    {(categories || []).map(cat => (
                                                        <option key={cat} value={cat}>{cat}</option>
                                                    ))}
                                                </select>
                                                <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-500">
                                                    <ChevronDown size={16} />
                                                </div>
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest ml-1 mb-1 block">Units Sold</label>
                                            <div className="relative">
                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-amber-500 font-mono text-xs">
                                                    <TrendingUp size={14} />
                                                </span>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={editingProduct.units_sold || 0}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, units_sold: parseInt(e.target.value) || 0 })}
                                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 pl-12 text-sm focus:border-amber-500 outline-none transition-all font-mono"
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    <textarea
                                        className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-sm min-h-[120px] focus:border-amber-500 outline-none transition-all text-zinc-400 leading-relaxed"
                                        value={editingProduct.description}
                                        onChange={(e) => setEditingProduct({ ...editingProduct, description: e.target.value })}
                                        placeholder="Ancient description of this craft..."
                                    />
                                </section>

                                <section className="space-y-4">
                                    <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Visual Assets</label>
                                    <div className="space-y-4">
                                        <div className="flex flex-col gap-2">
                                            <div className="flex items-center justify-between ml-1">
                                                <label className="text-[9px] text-zinc-500 font-bold uppercase tracking-widest">Main Cover Asset</label>
                                                <label className="cursor-pointer text-[9px] font-black text-amber-500 hover:text-amber-400 uppercase tracking-widest transition-colors">
                                                    <input
                                                        type="file"
                                                        className="hidden"
                                                        accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                        onChange={(e) => handleFileUpload(e, 'main')}
                                                    />
                                                    Upload Local File
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                value={editingProduct.image}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, image: e.target.value })}
                                                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-4 text-xs font-mono focus:border-amber-500 outline-none transition-all"
                                                placeholder="https://... or select local file"
                                            />
                                        </div>
                                        <div className="grid grid-cols-4 gap-2">
                                            {editingProduct.image && (
                                                <label className="aspect-square rounded-xl overflow-hidden border border-zinc-800 relative group cursor-pointer hover:border-amber-500 transition-all">
                                                    <input
                                                        type="file"
                                                        className="hidden"
                                                        accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                        onChange={(e) => handleFileUpload(e, 'main')}
                                                    />
                                                    <img
                                                        src={editingProduct.image}
                                                        className="w-full h-full object-cover"
                                                        alt="Main"
                                                        onError={(e) => {
                                                            (e.target as HTMLImageElement).src = 'https://placehold.co/400x400/18181b/amber?text=Broken+Artifact';
                                                        }}
                                                    />
                                                    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <ImageIcon size={16} className="text-amber-500 mb-1" />
                                                        <span className="px-2 py-1 bg-amber-500 text-black text-[8px] font-black rounded uppercase">Change Main</span>
                                                    </div>
                                                </label>
                                            )}
                                            {editingProduct.media && editingProduct.media.map((m, i) => (
                                                <div key={m.id} className="aspect-square rounded-xl overflow-hidden border border-zinc-800 relative group">
                                                    <img src={m.url} className="w-full h-full object-cover" alt={`Gallery ${i}`} />
                                                    <div className="absolute top-1 left-1 bg-black/60 rounded-md px-1 py-0.5 text-[8px] font-black text-amber-500">
                                                        {i === 0 ? 'HOVER' : `+${i + 1}`}
                                                    </div>
                                                    <div className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity gap-2">
                                                        <button
                                                            onClick={() => setAsMain(m.url)}
                                                            className="p-1.5 bg-amber-500 text-black rounded-lg hover:scale-110 transition-all"
                                                            title="Set as Main"
                                                        >
                                                            <Check size={12} strokeWidth={3} />
                                                        </button>
                                                        <button
                                                            onClick={() => setEditingProduct({
                                                                ...editingProduct,
                                                                media: editingProduct.media.filter((_, idx) => idx !== i)
                                                            })}
                                                            className="p-1.5 bg-red-500 text-white rounded-lg hover:scale-110 transition-all"
                                                            title="Remove"
                                                        >
                                                            <Trash2 size={12} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                            <label className="aspect-square rounded-xl bg-zinc-900 border border-zinc-800 border-dashed flex flex-col items-center justify-center gap-2 hover:border-amber-500/50 hover:bg-zinc-800 transition-all group cursor-pointer">
                                                <input
                                                    type="file"
                                                    className="hidden"
                                                    accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                    onChange={(e) => handleFileUpload(e, 'media')}
                                                />
                                                <ImageIcon size={16} className="text-zinc-700 group-hover:text-amber-500" />
                                                <span className="text-[8px] text-zinc-700 group-hover:text-amber-500 font-bold uppercase">Upload Media</span>
                                            </label>
                                            <button
                                                onClick={() => {
                                                    const url = prompt("Asset URL (Secondary for Hover Effect):");
                                                    if (url && editingProduct) {
                                                        const newMedia: ProductMedia = {
                                                            id: crypto.randomUUID(),
                                                            url,
                                                            type: 'image',
                                                            sort_order: (editingProduct.media ? editingProduct.media.length : 0)
                                                        };
                                                        setEditingProduct({
                                                            ...editingProduct,
                                                            media: [...(editingProduct.media || []), newMedia]
                                                        });
                                                    }
                                                }}
                                                className="aspect-square rounded-xl bg-zinc-900 border border-zinc-800 border-dashed flex flex-col items-center justify-center gap-2 hover:border-amber-500/50 hover:bg-zinc-800 transition-all group"
                                            >
                                                <Plus size={16} className="text-zinc-700 group-hover:text-amber-500" />
                                                <span className="text-[8px] text-zinc-700 group-hover:text-amber-500 font-bold uppercase">Add URL</span>
                                            </button>
                                        </div>
                                    </div>
                                </section>

                                {editingProduct.category === 'New Arrivals' && (
                                <section className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Fit & Sizing</label>
                                    </div>
                                    <p className="text-[10px] text-emerald-500/90 font-bold uppercase tracking-widest border border-emerald-500/30 bg-emerald-500/5 rounded-xl px-4 py-3">
                                        ⚡ This product uses its OWN sizes, colors & stock below (not the global Shirt Sizes page).
                                    </p>
                                    <div className="grid grid-cols-1 gap-6">
                                        <div className="space-y-4">
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="text"
                                                    disabled={!editingProduct}
                                                    placeholder="Add Size (e.g. M, L, XL)"
                                                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-amber-500 outline-none transition-all font-bold uppercase"
                                                    onKeyDown={(e) => {
                                                        if (e.key === 'Enter' && editingProduct && e.currentTarget.value.trim()) {
                                                            const newSize = e.currentTarget.value.trim().toUpperCase();
                                                            const currentSizes = editingProduct.sizes || [];
                                                            if (!currentSizes.includes(newSize)) {
                                                                setEditingProduct({
                                                                    ...editingProduct,
                                                                    sizes: [...currentSizes, newSize]
                                                                });
                                                            }
                                                            e.currentTarget.value = '';
                                                        }
                                                    }}
                                                />
                                            </div>

                                            {/* Size Chips / Manager */}
                                            {editingProduct.sizes && editingProduct.sizes.length > 0 ? (
                                                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800/50">
                                                    {editingProduct.sizes.map((size) => {
                                                        const stock = editingProduct.size_stocks?.[size] ?? 0;
                                                        const isSoldOut = stock <= 0;
                                                        const note = editingProduct.size_notes?.[size] || '';

                                                        return (
                                                            <div key={size} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 group gap-3">
                                                                <div className="flex items-center gap-3 w-full sm:w-auto">
                                                                    <span className={`text-sm font-bold uppercase ${isSoldOut ? 'line-through text-zinc-600' : 'text-zinc-200'}`}>
                                                                        {size}
                                                                    </span>
                                                                    <input
                                                                        type="text"
                                                                        value={note}
                                                                        onChange={(e) => {
                                                                            const updated = {
                                                                                ...editingProduct,
                                                                                size_notes: {
                                                                                    ...(editingProduct.size_notes || {}),
                                                                                    [size]: e.target.value
                                                                                }
                                                                            };
                                                                            setEditingProduct(syncStock(updated));
                                                                        }}
                                                                        className="flex-1 sm:w-56 bg-black border border-zinc-800 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-300 outline-none transition-all focus:border-amber-500"
                                                                        placeholder="Note e.g. 58 - 73 kg"
                                                                    />
                                                                </div>

                                                                <div className="flex items-center gap-4 w-full sm:w-auto">
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="text-[9px] uppercase font-black text-zinc-500 tracking-widest hidden sm:inline">Stock</span>
                                                                        <input
                                                                            type="number"
                                                                            min="0"
                                                                            value={stock}
                                                                            onChange={(e) => {
                                                                                const newStock = parseInt(e.target.value) || 0;
                                                                                const updated = {
                                                                                    ...editingProduct,
                                                                                    size_stocks: {
                                                                                        ...(editingProduct.size_stocks || {}),
                                                                                        [size]: newStock
                                                                                    }
                                                                                };
                                                                                setEditingProduct(syncStock(updated));
                                                                            }}
                                                                            className={`w-16 bg-black border rounded-lg px-2 py-1 text-center text-xs font-mono outline-none transition-all ${isSoldOut ? 'border-red-500/50 text-red-500' : 'border-zinc-800 text-amber-500 focus:border-amber-500'
                                                                                }`}
                                                                        />
                                                                    </div>

                                                                    <button
                                                                        onClick={() => {
                                                                            const newSizeStocks = { ...editingProduct.size_stocks };
                                                                            const newSizeNotes = { ...editingProduct.size_notes };
                                                                            delete newSizeStocks[size];
                                                                            delete newSizeNotes[size];
                                                                            const updated = {
                                                                                ...editingProduct,
                                                                                sizes: editingProduct.sizes!.filter(s => s !== size),
                                                                                size_stocks: newSizeStocks,
                                                                                size_notes: newSizeNotes
                                                                            };
                                                                            setEditingProduct(syncStock(updated));
                                                                        }}
                                                                        className="p-1.5 text-zinc-600 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                                                    >
                                                                        <Trash2 size={14} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <p className="text-xs text-zinc-600 font-mono italic px-2">No sizes configured. Press Enter to add.</p>
                                            )}
                                        </div>
                                    </div>
                                </section>
                                )}

{editingProduct.category !== 'New Arrivals' && editingProduct.category !== 'Best Sellers' && (
                                <section className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Colors</label>
                                    </div>
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                disabled={!editingProduct}
                                                placeholder="Add Color (e.g. #e11d48 or red)"
                                                className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-amber-500 outline-none transition-all font-bold uppercase"
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' && editingProduct && e.currentTarget.value.trim()) {
                                                        const newColor = e.currentTarget.value.trim();
                                                        const currentColors = editingProduct.colors || [];
                                                        if (!currentColors.includes(newColor)) {
                                                            setEditingProduct({
                                                                ...editingProduct,
                                                                colors: [...currentColors, newColor]
                                                            });
                                                        }
                                                        e.currentTarget.value = '';
                                                    }
                                                }}
                                            />
                                        </div>

                                        {/* Preset default colors — one click to add red / black / white */}
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-[9px] font-black uppercase tracking-widest text-zinc-500">Defaults:</span>
                                            {['red', 'black', 'white'].map(c => {
                                                const active = (editingProduct.colors || []).some(x => x.toLowerCase() === c);
                                                const cl = resolveColor(c);
                                                return (
                                                    <button
                                                        key={c}
                                                        onClick={() => {
                                                            const current = editingProduct.colors || [];
                                                            const exists = current.some(x => x.toLowerCase() === c);
                                                            setEditingProduct({
                                                                ...editingProduct,
                                                                colors: exists ? current.filter(x => x.toLowerCase() !== c) : [...current, c]
                                                            });
                                                        }}
                                                        className={`flex items-center gap-2 px-3 py-1.5 rounded-full border transition-all text-[10px] font-black uppercase tracking-widest ${active ? 'border-amber-500 bg-amber-500/10 text-amber-400' : 'border-zinc-800 text-zinc-500 hover:border-zinc-600'}`}
                                                    >
                                                        <span className="w-3.5 h-3.5 rounded-full border border-white/20" style={{ backgroundColor: cl, boxShadow: `0 0 8px ${cl}66` }} />
                                                        {c}
                                                        <span className={active ? 'text-amber-500' : 'text-zinc-600'}>{active ? '✓' : '+'}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {editingProduct.colors && editingProduct.colors.length > 0 ? (
                                            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-800/50">
                                                {editingProduct.colors.map((color) => {
                                                    const resolved = resolveColor(color);
                                                    const curImages = (() => {
                                                        const raw = editingProduct.color_images?.[color];
                                                        return Array.isArray(raw) ? raw : (raw ? [raw] : []);
                                                    })();
                                                    return (
                                                        <div key={color} className="p-4 space-y-3 group">
                                                            <div className="flex items-center gap-3">
                                                                <span
                                                                    className="w-6 h-6 rounded-full border border-white/20 ring-1 ring-black/40 shrink-0"
                                                                    style={{ backgroundColor: resolved, boxShadow: `0 0 10px ${resolved}66` }}
                                                                />
                                                                <span className={`text-sm font-bold uppercase ${/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(resolved) ? 'text-zinc-200' : 'text-zinc-500'}`}>
                                                                    {color}
                                                                </span>
                                                                <span className="text-[9px] font-mono text-zinc-600">{curImages.length} photo(s)</span>
                                                                <button
                                                                    onClick={() => {
                                                                        setEditingProduct({
                                                                            ...editingProduct,
                                                                            colors: editingProduct.colors!.filter(c => c !== color)
                                                                        });
                                                                    }}
                                                                    className="ml-auto p-1.5 text-zinc-600 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                                                    title="Remove color"
                                                                >
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            </div>

                                                            {/* Multiple photos per color — Front, Back, etc. */}
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-9">
                                                                {curImages.map((url, idx) => (
                                                                    <div key={`${color}-${idx}`} className="flex items-center gap-2">
                                                                        <span className="w-4 text-[8px] font-black uppercase tracking-widest text-zinc-600 text-right shrink-0">
                                                                            {idx === 0 ? 'Front' : idx === 1 ? 'Back' : `View ${idx + 1}`}
                                                                        </span>
                                                                        <input
                                                                            type="text"
                                                                            value={url}
                                                                            onChange={(e) => {
                                                                                const list = [...curImages];
                                                                                list[idx] = e.target.value;
                                                                                setEditingProduct({
                                                                                    ...editingProduct,
                                                                                    color_images: {
                                                                                        ...(editingProduct.color_images || {}),
                                                                                        [color]: list
                                                                                    }
                                                                                });
                                                                            }}
                                                                            className="flex-1 bg-black border border-zinc-800 rounded-lg px-3 py-1.5 text-xs font-mono text-zinc-300 outline-none transition-all focus:border-amber-500"
                                                                            placeholder={`Image URL ${idx === 0 ? '(front)' : idx === 1 ? '(back)' : ''}`}
                                                                        />
                                                                        <label className="cursor-pointer shrink-0 p-1.5 bg-zinc-800/60 hover:bg-amber-500/20 border border-zinc-700 hover:border-amber-500 rounded-lg text-zinc-400 hover:text-amber-400 transition-colors" title="Upload photo">
                                                                            <input
                                                                                type="file"
                                                                                className="hidden"
                                                                                accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                                                onChange={(e) => handleColorImageReplace(e, color, idx)}
                                                                            />
                                                                            <Upload size={14} />
                                                                        </label>
                                                                        <img src={url} alt="" className="w-9 h-9 rounded-lg object-cover border border-zinc-800 shrink-0" />
                                                                        <button
                                                                            onClick={() => {
                                                                                const list = [...curImages];
                                                                                list.splice(idx, 1);
                                                                                setEditingProduct({
                                                                                    ...editingProduct,
                                                                                    color_images: {
                                                                                        ...(editingProduct.color_images || {}),
                                                                                        [color]: list
                                                                                    }
                                                                                });
                                                                            }}
                                                                            className="p-1.5 text-zinc-600 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                                                            title="Remove photo"
                                                                        >
                                                                            <X size={12} />
                                                                        </button>
                                                                    </div>
                                                                ))}
                                                            </div>

                                                            <div className="flex items-center gap-2 pl-9">
                                                                <button
                                                                    onClick={() => {
                                                                        const list = [...curImages];
                                                                        list.push('');
                                                                        setEditingProduct({
                                                                            ...editingProduct,
                                                                            color_images: {
                                                                                ...(editingProduct.color_images || {}),
                                                                                [color]: list
                                                                            }
                                                                        });
                                                                    }}
                                                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800/60 border border-zinc-700 hover:border-amber-500 rounded-lg text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition-colors"
                                                                >
                                                                    <Plus size={12} /> Add Photo
                                                                </button>
                                                                <label className="cursor-pointer flex items-center gap-1.5 px-3 py-1.5 bg-zinc-800/60 border border-zinc-700 hover:border-amber-500 rounded-lg text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-amber-400 transition-colors" title="Upload photo for this color">
                                                                    <input
                                                                        type="file"
                                                                        className="hidden"
                                                                        accept="image/jpeg,image/png,image/svg+xml,image/webp"
                                                                        onChange={(e) => handleColorImageAppend(e, color)}
                                                                    />
                                                                    <Upload size={12} /> Upload Photo
                                                                </label>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-zinc-600 font-mono italic px-2">No colors configured. Click a default or press Enter to add.</p>
                                        )}
                                    </div>
                                </section>
                                )}

                                {editingProduct.category === 'New Arrivals' && (
                                <section className="space-y-4">
                                    <div className="flex items-center justify-between">
                                        <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Variants & Stock</label>
                                        <button
                                            onClick={addVariant}
                                            className="text-[10px] font-black text-zinc-500 hover:text-white transition-all uppercase tracking-widest flex items-center gap-1"
                                        >
                                            <Plus size={12} /> Add Variant
                                        </button>
                                    </div>

                                    {!editingProduct.variants || editingProduct.variants.length === 0 ? (
                                        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex items-center justify-between">
                                            <div>
                                                <p className="text-xs font-bold text-white uppercase tracking-wider">Base Stock Quantity</p>
                                                <p className="text-[10px] text-zinc-500 font-mono mt-1">Direct inventory for this item</p>
                                            </div>
                                            <div className="w-32">
                                                <input
                                                    type="number"
                                                    value={editingProduct.stock_quantity || 0}
                                                    onChange={(e) => setEditingProduct({ ...editingProduct, stock_quantity: parseInt(e.target.value) || 0 })}
                                                    className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-center text-sm font-mono outline-none focus:border-amber-500"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
                                            {editingProduct.variants.map((v, i) => (
                                                <div key={v.id} className={`p-4 flex items-center justify-between gap-4 ${i !== 0 ? 'border-t border-zinc-800/50' : ''}`}>
                                                    <div className="flex-1 space-y-2">
                                                        <input
                                                            type="text"
                                                            value={v.name}
                                                            onChange={(e) => updateVariant(v.id, { name: e.target.value })}
                                                            className="bg-transparent border-none outline-none text-xs font-black uppercase tracking-widest text-white w-full"
                                                            placeholder="Variant Name"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={v.sku}
                                                            onChange={(e) => updateVariant(v.id, { sku: e.target.value })}
                                                            className="bg-transparent border-none outline-none text-[9px] text-zinc-500 font-mono w-full"
                                                            placeholder="SKU-..."
                                                        />
                                                    </div>
                                                    <div className="w-24 flex flex-col items-center gap-1">
                                                        <span className="text-[8px] text-zinc-600 font-bold uppercase tracking-widest">In Stock</span>
                                                        <input
                                                            type="number"
                                                            value={v.stock_quantity}
                                                            onChange={(e) => updateVariant(v.id, { stock_quantity: parseInt(e.target.value) || 0 })}
                                                            className="w-full bg-black border border-zinc-800 rounded-lg p-2 text-center text-xs font-mono outline-none focus:border-amber-500"
                                                        />
                                                    </div>
                                                    <button
                                                        onClick={() => removeVariant(v.id)}
                                                        className="p-2 text-zinc-700 hover:text-red-500 transition-all"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>
                                )}

                                <section className="space-y-4">
                                    <label className="text-[10px] font-black text-amber-500 uppercase tracking-[0.3em]">Low Stock Warning</label>
                                    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-6 flex items-center justify-between">
                                        <div>
                                            <p className="text-xs font-bold text-white uppercase tracking-wider">Optional</p>
                                            <p className="text-[10px] text-zinc-500 font-mono mt-1">Shows "Only X left" to customers when stock falls to this number. Leave empty to hide.</p>
                                        </div>
                                        <div className="w-32">
                                            <input
                                                type="number"
                                                min={0}
                                                value={editingProduct.low_stock_threshold || ''}
                                                onChange={(e) => setEditingProduct({ ...editingProduct, low_stock_threshold: e.target.value ? parseInt(e.target.value) : undefined })}
                                                className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-center text-sm font-mono outline-none focus:border-amber-500"
                                                placeholder="10"
                                            />
                                        </div>
                                    </div>
                                </section>
                            </div>
                        </div>

                        <div className="p-8 border-t border-zinc-900 bg-zinc-950 flex gap-4">
                            <button
                                onClick={handleSaveProduct}
                                disabled={isSaving}
                                className="flex-1 py-4 bg-amber-500 text-black font-black uppercase tracking-widest text-xs rounded-2xl hover:scale-105 transition-all shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                                {isSaving ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                                        Sealing Archives...
                                    </>
                                ) : (
                                    <>
                                        <Save size={16} /> Save Product
                                    </>
                                )}
                            </button>
                            <button
                                onClick={() => setEditingProduct(null)}
                                className="px-8 py-4 bg-zinc-900 border border-zinc-800 text-white font-black uppercase tracking-widest text-xs rounded-2xl hover:bg-zinc-800 transition-all"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Category Management Modal */}
            {isCategoryModalOpen && (
                <div className="fixed inset-0 z-[200] flex justify-center items-center p-6">
                    <div className="absolute inset-0 bg-black/90 backdrop-blur-xl" onClick={() => setIsCategoryModalOpen(false)}></div>
                    <div className="relative w-full max-w-md bg-zinc-950 border border-zinc-900 rounded-[2rem] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-300">
                        <div className="p-6 border-b border-zinc-900 flex items-center justify-between bg-zinc-900/10">
                            <div className="flex items-center gap-3">
                                <Tag className="text-amber-500" size={20} />
                                <h3 className="font-display font-black uppercase tracking-tighter text-lg">Manage Categories</h3>
                            </div>
                            <button onClick={() => setIsCategoryModalOpen(false)} className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl hover:bg-zinc-800 transition-all text-zinc-400 hover:text-white">
                                <X size={16} />
                            </button>
                        </div>

                        <div className="p-6 space-y-6 flex-1 overflow-y-auto max-h-[60vh] custom-scrollbar">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={newCategoryName}
                                    onChange={(e) => setNewCategoryName(e.target.value)}
                                    placeholder="New Category Name..."
                                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-sm focus:border-amber-500 outline-none transition-all font-bold placeholder:font-normal"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' && newCategoryName.trim() && settings && onUpdateSettings) {
                                            onUpdateSettings({ ...settings, categories: [...(settings.categories || []), newCategoryName.trim()] });
                                            setNewCategoryName('');
                                        }
                                    }}
                                />
                                <button
                                    onClick={() => {
                                        if (newCategoryName.trim() && settings && onUpdateSettings) {
                                            onUpdateSettings({ ...settings, categories: [...(settings.categories || []), newCategoryName.trim()] });
                                            setNewCategoryName('');
                                        }
                                    }}
                                    disabled={!newCategoryName.trim()}
                                    className="bg-amber-500 text-black px-4 rounded-xl font-black uppercase tracking-widest text-[10px] hover:bg-amber-400 transition-colors disabled:opacity-50 flex items-center gap-1"
                                >
                                    <Plus size={14} /> Add
                                </button>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-zinc-500 uppercase tracking-widest ml-1 mb-2 block">All Categories</label>
                                <div className="space-y-1">
                                    {([...new Set(['Uncategorized', ...(settings?.categories || [])])]).map((cat, idx) => (
                                        <div key={`${cat}-${idx}`} className="flex items-center justify-between p-3 bg-zinc-900/50 rounded-xl border border-zinc-800 group hover:border-zinc-700 transition-all">
                                            <div className="flex items-center gap-3 flex-1">
                                                <Tag size={12} className="text-amber-500/50" />
                                                <span className="text-xs font-bold uppercase tracking-widest text-zinc-300">{cat}</span>
                                            </div>
                                            
                                            {cat !== 'Uncategorized' && (
                                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button 
                                                        onClick={() => {
                                                            const newName = prompt("Enter new name for category:", cat);
                                                            if (newName && newName.trim() && settings && onUpdateSettings) {
                                                                const updatedCats = (settings.categories || []).map(c => c === cat ? newName.trim() : c);
                                                                onUpdateSettings({ ...settings, categories: updatedCats });
                                                            }
                                                        }}
                                                        className="p-1.5 text-zinc-500 hover:text-amber-500 hover:bg-amber-500/10 rounded-lg transition-all"
                                                        title="Rename"
                                                    >
                                                        <Edit2 size={12} />
                                                    </button>
                                                    <button 
                                                        onClick={() => {
                                                            if (window.confirm(`Dissolve the "${cat}" category? Products won't be deleted.`)) {
                                                                if (settings && onUpdateSettings) {
                                                                    const updatedCats = (settings.categories || []).filter(c => c !== cat);
                                                                    onUpdateSettings({ ...settings, categories: updatedCats });
                                                                }
                                                            }
                                                        }}
                                                        className="p-1.5 text-zinc-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all"
                                                        title="Delete"
                                                    >
                                                        <Trash2 size={12} />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// Utils
function getTotalStock(product: Product, settings?: SiteSettings | null) {
    // Best Sellers & New Arrivals manage their own stock per product.
    if (product.category === 'Best Sellers' || product.category === 'New Arrivals') {
        if (product.colors && product.colors.length > 0 && product.color_size_stocks && Object.keys(product.color_size_stocks).length > 0) {
            return Object.values(product.color_size_stocks).reduce((acc, c) => acc + Object.values(c || {}).reduce((a, b) => a + (b || 0), 0), 0);
        }
        if (product.colors && product.colors.length > 0 && product.color_stocks && Object.keys(product.color_stocks).length > 0) {
            return Object.values(product.color_stocks).reduce((acc, s) => acc + (s || 0), 0);
        }
        if (product.variants && product.variants.length > 0) {
            return product.variants.reduce((acc, v) => acc + (v?.stock_quantity || 0), 0);
        }
        if (product.sizes && product.sizes.length > 0 && product.size_stocks) {
            return Object.values(product.size_stocks).reduce((acc, s) => acc + (s || 0), 0);
        }
        return product.stock_quantity || 0;
    }
    // Everything else is a regular shirt — stock lives in the global Shirt Sizes page.
    return totalShirtStock(settings, productSleeve(product));
}

function getStockColor(product: Product, settings?: SiteSettings | null) {
    const stock = getTotalStock(product, settings);
    if (stock === 0) return 'bg-red-500';
    if (stock < 10) return 'bg-amber-500';
    return 'bg-green-500';
}

export default ProductManager;
