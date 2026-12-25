import React, { useState } from 'react';
import {
    Plus,
    Trash2,
    Tag,
    Calendar,
    Check,
    X,
    Percent,
    DollarSign,
    AlertCircle
} from 'lucide-react';
import { Coupon } from '../../types';
import { dbCoupons } from '../../database';

interface CouponManagerProps {
    coupons: Coupon[];
    onUpdate: (coupons: Coupon[]) => void;
}

const CouponManager: React.FC<CouponManagerProps> = ({ coupons, onUpdate }) => {
    const [isAdding, setIsAdding] = useState(false);
    const [newCoupon, setNewCoupon] = useState<Partial<Coupon>>({
        code: '',
        type: 'percentage',
        value: 0,
        min_order_amount: 0,
        is_active: true
    });

    const handleAdd = async () => {
        if (!newCoupon.code || !newCoupon.value) return;

        try {
            const { code, type, value, min_order_amount, is_active, expiry_date } = newCoupon;
            await dbCoupons.add({
                code: (code || '').toUpperCase(),
                type: (type || 'percentage') as 'percentage' | 'fixed',
                value: value || 0,
                min_order_amount: min_order_amount || 0,
                is_active: is_active !== false,
                expiry_date
            });
            const fresh = await dbCoupons.getAll();
            onUpdate(fresh);
            setIsAdding(false);
            setNewCoupon({
                code: '',
                type: 'percentage',
                value: 0,
                min_order_amount: 0,
                is_active: true
            });
        } catch (err: any) {
            alert(`Divine failure: Could not save coupon.\nError: ${err.message || err}`);
        }
    };

    const handleDelete = async (id: string) => {
        if (window.confirm('Dissolve this discount decree?')) {
            try {
                await dbCoupons.delete(id);
                const fresh = await dbCoupons.getAll();
                onUpdate(fresh);
            } catch (err: any) {
                alert(`Divine failure: Could not delete coupon.\nError: ${err.message || err}`);
            }
        }
    };

    const toggleStatus = async (coupon: Coupon) => {
        try {
            await dbCoupons.update(coupon.id, { is_active: !coupon.is_active });
            const fresh = await dbCoupons.getAll();
            onUpdate(fresh);
        } catch (err: any) {
            alert(`Divine failure: Could not toggle coupon.\nError: ${err.message || err}`);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-2xl font-display font-black uppercase tracking-tighter">Discount Decrees</h3>
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold mt-1">Manage ancient codes and sacrificial offers</p>
                </div>
                <button
                    onClick={() => setIsAdding(true)}
                    className="flex items-center gap-2 px-6 py-2.5 bg-amber-500 text-black font-black text-xs uppercase tracking-widest rounded-xl hover:scale-105 transition-all shadow-lg shadow-amber-500/20"
                >
                    <Plus size={16} /> Create Code
                </button>
            </div>

            {isAdding && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-8 space-y-6 animate-in slide-in-from-top duration-300">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="space-y-2">
                            <label className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Secret Code</label>
                            <input
                                type="text"
                                placeholder="ANCIENT20"
                                value={newCoupon.code}
                                onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                                className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-sm font-bold focus:border-amber-500 outline-none transition-all uppercase"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Reward Type</label>
                            <div className="flex bg-black p-1 rounded-xl border border-zinc-800">
                                <button
                                    onClick={() => setNewCoupon({ ...newCoupon, type: 'percentage' })}
                                    className={`flex-1 flex items-center justify-center py-2 rounded-lg text-xs font-bold transition-all ${newCoupon.type === 'percentage' ? 'bg-amber-500 text-black' : 'text-zinc-500'}`}
                                >
                                    <Percent size={14} className="mr-1" /> PERCENT
                                </button>
                                <button
                                    onClick={() => setNewCoupon({ ...newCoupon, type: 'fixed' })}
                                    className={`flex-1 flex items-center justify-center py-2 rounded-lg text-xs font-bold transition-all ${newCoupon.type === 'fixed' ? 'bg-amber-500 text-black' : 'text-zinc-500'}`}
                                >
                                    <DollarSign size={14} className="mr-1" /> FIXED
                                </button>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Sacrifice Value</label>
                            <input
                                type="number"
                                placeholder="0"
                                value={newCoupon.value}
                                onChange={(e) => setNewCoupon({ ...newCoupon, value: parseFloat(e.target.value) })}
                                className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-sm font-mono focus:border-amber-500 outline-none transition-all"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] text-zinc-500 font-black uppercase tracking-widest ml-1">Min Order</label>
                            <input
                                type="number"
                                placeholder="0"
                                value={newCoupon.min_order_amount}
                                onChange={(e) => setNewCoupon({ ...newCoupon, min_order_amount: parseFloat(e.target.value) })}
                                className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-sm font-mono focus:border-amber-500 outline-none transition-all"
                            />
                        </div>
                    </div>
                    <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                        <button
                            onClick={() => setIsAdding(false)}
                            className="px-6 py-2 text-xs font-black uppercase tracking-widest text-zinc-500 hover:text-white transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleAdd}
                            className="px-8 py-2 bg-amber-500 text-black font-black text-xs uppercase tracking-widest rounded-xl hover:scale-105 transition-all"
                        >
                            Enact Decree
                        </button>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {coupons.map(coupon => (
                    <div key={coupon.id} className={`bg-zinc-950 border rounded-3xl p-6 transition-all hover:translate-y-[-4px] ${coupon.is_active ? 'border-zinc-900 shadow-xl' : 'border-zinc-900/50 opacity-60'}`}>
                        <div className="flex items-start justify-between mb-6">
                            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-2xl text-amber-500">
                                <Tag size={20} />
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => toggleStatus(coupon)}
                                    className={`p-2 rounded-lg border transition-all ${coupon.is_active ? 'bg-green-500/10 border-green-500/20 text-green-500' : 'bg-red-500/10 border-red-500/20 text-red-500'}`}
                                    title={coupon.is_active ? 'Deactivate' : 'Activate'}
                                >
                                    {coupon.is_active ? <Check size={16} /> : <X size={16} />}
                                </button>
                                <button
                                    onClick={() => handleDelete(coupon.id)}
                                    className="p-2 bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-500 hover:text-red-500 hover:border-red-500/20 transition-all"
                                >
                                    <Trash2 size={16} />
                                </button>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <h4 className="text-xl font-display font-black text-white uppercase tracking-tighter">{coupon.code}</h4>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="px-2 py-0.5 bg-zinc-900 border border-zinc-800 rounded text-[8px] font-black text-amber-500 uppercase tracking-widest">
                                        {coupon.type === 'percentage' ? `${coupon.value}% OFF` : `$${coupon.value} OFF`}
                                    </span>
                                    {coupon.min_order_amount > 0 && (
                                        <span className="text-[8px] text-zinc-500 font-black uppercase tracking-widest">
                                            Min: ${coupon.min_order_amount}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="pt-4 border-t border-zinc-900/50 flex items-center justify-between">
                                <div className="flex items-center gap-2 text-zinc-500">
                                    <Calendar size={12} />
                                    <span className="text-[10px] font-bold uppercase tracking-widest">Created {new Date(coupon.created_at).toLocaleDateString()}</span>
                                </div>
                                <div className="text-right">
                                    <p className="text-sm font-mono font-black text-white">{coupon.usage_count}</p>
                                    <p className="text-[8px] text-zinc-600 uppercase font-black tracking-widest">Rituals Used</p>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}

                {coupons.length === 0 && !isAdding && (
                    <div className="col-span-full py-20 bg-zinc-950/50 border border-zinc-900 border-dashed rounded-[3rem] flex flex-col items-center justify-center text-zinc-700">
                        <AlertCircle size={48} className="mb-4 opacity-20" />
                        <p className="text-xs font-black uppercase tracking-[0.3em]">No discount active in this era</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CouponManager;
