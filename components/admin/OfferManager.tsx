import React, { useMemo, useState } from 'react';
import { Gift, Plus, Trash2, Power, Percent, Tag, Timer, Loader2, X, CalendarClock } from 'lucide-react';
import { Offer, OfferKind, SiteSettings } from '../../types';
import { dbOffers } from '../../database';
import { fromDateTimeLocal, toDateTimeLocal } from '../../lib/sale';
import {
  isOfferLive,
  offerCountdownMs,
  ALL_CATEGORIES,
  CATEGORY_LABEL,
  SLEEVE_LABEL,
  type OfferSleeve,
} from '../../lib/offers';
import { formatTimeLeft } from '../../lib/sale';

interface OfferManagerProps {
  offers: Offer[];
  onUpdate: (offers: Offer[]) => void;
  settings: SiteSettings;
  showToast: (message: string) => void;
}

const KINDS: { value: OfferKind; label: string; icon: typeof Gift }[] = [
  { value: 'bogo', label: 'Buy N Get M Free', icon: Gift },
  { value: 'percent', label: 'Percentage Off', icon: Percent },
  { value: 'fixed', label: 'Fixed Amount Off', icon: Tag },
];

const blank = (categories: string[]): Omit<Offer, 'id'> => ({
  name: '',
  category: ALL_CATEGORIES,
  kind: 'bogo',
  sleeve: 'any',
  buy_qty: 2,
  get_qty: 1,
  discount_percent: 10,
  discount_amount: 50,
  starts_at: null,
  ends_at: null,
  is_active: true,
  usage_limit: null,
  used_count: 0,
});

const OfferManager: React.FC<OfferManagerProps> = ({ offers, onUpdate, settings, showToast }) => {
  const categories = useMemo(
    () => (settings?.categories || []).filter(c => c.toLowerCase() !== 'best sellers'),
    [settings],
  );
  // "All categories" is offered first so a whole-shop offer is the default,
  // not an accident of which category happens to sort first.
  const categoryOptions = useMemo(() => [ALL_CATEGORIES, ...categories], [categories]);
  const [draft, setDraft] = useState<Omit<Offer, 'id'> | null>(null);
  const [saving, setSaving] = useState(false);

  const set = <K extends keyof Omit<Offer, 'id'>>(k: K, v: Omit<Offer, 'id'>[K]) =>
    setDraft(d => (d ? { ...d, [k]: v } : d));

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return showToast('NAME THE OFFER FIRST');
    if (!draft.category) return showToast('PICK A CATEGORY');
    setSaving(true);
    try {
      const saved = await dbOffers.add(draft);
      onUpdate([...(offers || []), { ...draft, id: saved.id } as Offer]);
      setDraft(null);
      showToast('OFFER PUBLISHED');
    } catch (e: any) {
      showToast(e?.message?.includes('offers') ? 'RUN THE OFFERS SQL FIRST' : 'COULD NOT SAVE OFFER');
    } finally {
      setSaving(false);
    }
  };

  const setActive = async (id: string, is_active: boolean) => {
    onUpdate(offers.map(o => (o.id === id ? { ...o, is_active } : o)));
    try {
      await dbOffers.update(id, { is_active });
    } catch {
      showToast('COULD NOT UPDATE OFFER');
    }
  };

  const remove = async (id: string) => {
    onUpdate(offers.filter(o => o.id !== id));
    try {
      await dbOffers.delete(id);
      showToast('OFFER DELETED');
    } catch {
      showToast('COULD NOT DELETE OFFER');
    }
  };

  const card = (o: Offer) => {
    const live = isOfferLive(o);
    const ms = offerCountdownMs(o);
    const title =
      o.kind === 'bogo'
        ? `Buy ${o.buy_qty} Get ${o.get_qty} Free`
        : o.kind === 'percent'
          ? `${o.discount_percent}% off`
          : `EGP ${o.discount_amount} off`;

    return (
      <div
        key={o.id}
        className={`p-5 rounded-2xl border transition-colors ${
          live ? 'border-amber-500/30 bg-amber-500/[0.06]' : 'border-zinc-900 bg-zinc-950/40'
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-bold text-sm uppercase tracking-wider truncate">{o.name}</p>
            <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mt-1">
              {title} &middot; {CATEGORY_LABEL(o.category)}
            </p>
            {(o.sleeve || 'any') !== 'any' && (
              <p className="inline-block mt-1.5 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-amber-400">
                {SLEEVE_LABEL[o.sleeve || 'any']}
              </p>
            )}
          </div>
          <button
            onClick={() => setActive(o.id, !o.is_active)}
            className={`relative w-12 h-6 rounded-full flex-shrink-0 transition-all duration-300 ${
              o.is_active ? 'bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]' : 'bg-zinc-800'
            }`}
            aria-label="toggle offer"
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full transition-all duration-300 ${
                o.is_active ? 'left-[26px] bg-black' : 'left-0.5 bg-zinc-500'
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          {live ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-green-500/10 border border-green-500/25 text-[9px] font-black uppercase tracking-widest text-green-400">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400" /> Running now
            </span>
          ) : (
            <span className="px-2 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-zinc-500">
              {o.is_active ? (ms === 0 ? 'Ended' : 'Not started') : 'Paused'}
            </span>
          )}
          {ms !== null && live && (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-red-500/10 border border-red-500/25 text-[9px] font-black uppercase tracking-widest text-red-400">
              <Timer size={11} /> ends in {formatTimeLeft(ms)}
            </span>
          )}
          {o.usage_limit ? (
            <span className="px-2 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-[9px] font-black uppercase tracking-widest text-zinc-400">
              {o.used_count || 0} / {o.usage_limit} used
            </span>
          ) : null}
        </div>

        <button
          onClick={() => remove(o.id)}
          className="mt-4 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-600 hover:text-red-400 transition-colors"
        >
          <Trash2 size={12} /> Delete
        </button>
      </div>
    );
  };

  const editor = (
    <div className="p-6 rounded-2xl border border-amber-500/30 bg-amber-500/[0.05] space-y-5">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-black uppercase tracking-widest text-amber-400">New Offer</h4>
        <button onClick={() => setDraft(null)} className="text-zinc-500 hover:text-white">
          <X size={16} />
        </button>
      </div>

      <div>
        <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
          Offer name (shown to nobody, for your records)
        </label>
        <input
          value={draft?.name || ''}
          onChange={e => set('name', e.target.value)}
          placeholder="e.g. T-Shirt Weekend"
          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
          Applies to category
        </label>
        <select
          value={draft?.category || ''}
          onChange={e => set('category', e.target.value)}
          className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
        >
          {categoryOptions.map(c => (
            <option key={c} value={c} className="bg-zinc-950">
              {c === ALL_CATEGORIES ? 'Both / all categories' : c}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
          Applies to sleeves
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(['any', 'short', 'long'] as OfferSleeve[]).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => set('sleeve', s)}
              className={`px-3 py-2.5 rounded-lg border text-[10px] font-black uppercase tracking-widest transition-all ${
                (draft?.sleeve || 'any') === s
                  ? 'bg-amber-500 text-black border-amber-500'
                  : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-amber-500/50'
              }`}
            >
              {SLEEVE_LABEL[s]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-zinc-500 text-left">
          {draft?.sleeve === 'any'
            ? 'Short and long sleeves both count toward this offer.'
            : `Only ${
                draft?.sleeve === 'short' ? 'short-sleeve' : 'long-sleeve'
              } pieces count. The other sleeve is charged normally, even in the same category.`}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        <div>
          <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
            Type of offer
          </label>
          <div className="grid grid-cols-3 gap-2">
            {KINDS.map(k => (
              <button
                key={k.value}
                onClick={() => set('kind', k.value)}
                className={`px-2 py-2.5 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all ${
                  draft?.kind === k.value
                    ? 'bg-amber-500 text-black border-amber-500'
                    : 'bg-zinc-950 border-zinc-800 text-zinc-400 hover:border-amber-500/50'
                }`}
              >
                {k.value === 'bogo' ? 'Buy/Get' : k.value === 'percent' ? 'Percent' : 'Amount'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {draft?.kind === 'bogo' && (
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
              Customer buys
            </label>
            <input
              type="number" min={1} value={draft.buy_qty ?? 2}
              onChange={e => set('buy_qty', parseInt(e.target.value) || 1)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
              Gets free
            </label>
            <input
              type="number" min={1} value={draft.get_qty ?? 1}
              onChange={e => set('get_qty', parseInt(e.target.value) || 1)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <p className="col-span-2 text-[11px] text-zinc-500 leading-relaxed text-left">
            The cheapest qualifying pieces become the free ones, so nobody can game it. With
            buy {draft?.buy_qty ?? 2} get {draft?.get_qty ?? 1} free, three eligible pieces in the cart
            means one of them free.
          </p>
        </div>
      )}

      {draft?.kind === 'percent' && (
        <div>
          <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
            Percentage off
          </label>
          <input
            type="number" min={1} max={100} value={draft.discount_percent ?? 10}
            onChange={e => set('discount_percent', parseInt(e.target.value) || 1)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
          />
          <p className="mt-1.5 text-[11px] text-zinc-500 text-left">
            Never worse than a price the customer already gets from a sale &mdash; the better of the
            two wins.
          </p>
        </div>
      )}

      {draft?.kind === 'fixed' && (
        <div>
          <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
            Amount off (EGP)
          </label>
          <input
            type="number" min={1} value={draft.discount_amount ?? 50}
            onChange={e => set('discount_amount', parseFloat(e.target.value) || 1)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="flex items-center gap-1.5 text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
            <CalendarClock size={12} /> Ends on (optional)
          </label>
          <input
            type="datetime-local"
            value={toDateTimeLocal(draft?.ends_at)}
            onChange={e => set('ends_at', fromDateTimeLocal(e.target.value))}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2.5 text-xs focus:border-amber-500 focus:outline-none text-white"
          />
        </div>
        <div>
          <label className="block text-[10px] text-zinc-500 uppercase tracking-widest font-black mb-1.5">
            Times it may be used (optional)
          </label>
          <input
            type="number" min={1} value={draft?.usage_limit ?? ''}
            onChange={e => set('usage_limit', e.target.value ? parseInt(e.target.value) : null)}
            placeholder="Unlimited"
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-3 bg-amber-500 text-black rounded-lg text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all disabled:opacity-60"
        >
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          Publish offer
        </button>
        <p className="text-[10px] text-zinc-500">Applies automatically at checkout. No code for the customer to type.</p>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20">
            <Gift className="text-amber-500" size={20} />
          </div>
          <div>
            <h3 className="text-xl font-display font-black uppercase tracking-tighter">Offers</h3>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-black">
              {(offers || []).filter(o => isOfferLive(o)).length} running now &middot;{' '}
              {(offers || []).length} total
            </p>
          </div>
        </div>
        {!draft && (
          <button
            onClick={() => setDraft(blank(categories))}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-amber-500 text-black rounded-lg text-xs font-black uppercase tracking-widest hover:bg-amber-400 transition-all"
          >
            <Plus size={14} /> New offer
          </button>
        )}
      </div>

      {draft && editor}

      {(offers || []).length === 0 ? (
        <div className="py-16 text-center border border-zinc-900 rounded-3xl bg-zinc-950/20">
          <Gift className="w-10 h-10 text-zinc-800 mx-auto mb-4 opacity-50" />
          <p className="text-zinc-600 font-display tracking-widest uppercase text-sm">No offers yet</p>
          <p className="text-zinc-700 text-[10px] mt-2 uppercase tracking-tight">
            Create one to get buy 2 get 1 free, or a percentage off
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">{offers.map(card)}</div>
      )}

      <div className="flex items-start gap-3 p-4 rounded-2xl border border-zinc-900 bg-zinc-950/40">
        <Power size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
        <p className="text-[11px] leading-relaxed text-zinc-400 text-left">
          <span className="text-zinc-200 font-bold">How an offer is applied.</span> The customer adds
          eligible pieces to the cart and the best running offer applies by itself at checkout
          &mdash; the cheapest qualifying pieces are the free ones. Eligibility is the category plus
          the sleeve you chose, so pieces outside that scope never count toward the offer, even in
          the same category. If a piece is already on a timed sale, the customer gets whichever is
          better, never both. Deleting an offer removes it immediately.
        </p>
      </div>
    </div>
  );
};

export default OfferManager;
