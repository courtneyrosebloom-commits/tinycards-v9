import { useState } from 'react';
import { Play, Award, Lock, Plus, Check } from 'lucide-react';
import type { Card, DeckInfo, ProfileId } from '@/lib/types';
import { CardImage } from '@/components/CardImage';
import { computeTiers, cardTier, TIER_UNLOCK_ACCURACY, getTierScope, setTierScope, type TierScope } from '@/lib/tiers';

interface Props {
  deck: DeckInfo;
  cards: Card[];
  mastery: number; // 0-100
  onStudy: () => void;
  onPracticeTiers?: (cards: Card[], title: string) => void;
  onOpenPath?: () => void;
  profile?: ProfileId;
}

/** Ring color tiers: red -> orange -> green -> gold at 100%. */
export function masteryTier(pct: number): { color: string; softBg: string; text: string; label: string } {
  if (pct >= 100) return { color: '#EAB308', softBg: 'bg-amber-100', text: 'text-amber-600', label: 'Mastered' };
  if (pct >= 70) return { color: '#22C55E', softBg: 'bg-emerald-100', text: 'text-emerald-600', label: 'Almost there' };
  if (pct >= 35) return { color: '#F97316', softBg: 'bg-orange-100', text: 'text-orange-600', label: 'Getting there' };
  return { color: '#EF4444', softBg: 'bg-rose-100', text: 'text-rose-600', label: 'Just started' };
}

export function MasteryRing({ pct }: { pct: number }) {
  const r = 20;
  const c = 2 * Math.PI * r;
  const tier = masteryTier(pct);
  const mastered = pct >= 100;
  return (
    <div className="relative shrink-0">
      <svg
        width="52"
        height="52"
        viewBox="0 0 52 52"
        className={`shrink-0 -rotate-90 ${mastered ? 'ring-shimmer' : ''}`}
        role="img"
        aria-label={`${tier.label}: ${pct}% mastery`}
      >
        <circle cx="26" cy="26" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={tier.color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(pct, 100) / 100)}
          className="transition-all duration-700"
        />
        <text x="26" y="26" textAnchor="middle" dy="5" fontSize="12" fontWeight="800" fill="#334155" transform="rotate(90 26 26)">
          {pct}%
        </text>
      </svg>
      {mastered && (
        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 border-2 border-white flex items-center justify-center shadow-sm">
          <Award size={11} className="text-white" />
        </span>
      )}
    </div>
  );
}

/** Right-side plus/arrow tier selector for decks with multiple difficulty tiers. */
function TierPickerMenu({
  cards,
  scope,
  onChange,
}: {
  cards: Card[];
  scope: TierScope | null;
  onChange: (scope: TierScope) => void;
}) {
  const [open, setOpen] = useState(false);
  const tiers = computeTiers(cards);
  const active = scope ?? tiers.reduce((m, t) => (t.unlocked ? t.tier : m), 1);

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Choose difficulty tier"
        className="w-9 h-9 rounded-xl bg-brand-50 active:bg-brand-100 text-brand-700 border border-brand-200 flex items-center justify-center transition-colors"
      >
        <Plus size={16} className={`transition-transform ${open ? 'rotate-45' : ''}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-10 z-40 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5 card-enter">
            <p className="px-3 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">Difficulty tier</p>
            {tiers.map((t) => (
              <button
                key={t.tier}
                onClick={() => {
                  if (t.unlocked) {
                    onChange(t.tier);
                    setOpen(false);
                  }
                }}
                disabled={!t.unlocked}
                className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-sm transition-colors ${
                  t.unlocked ? 'hover:bg-slate-50 active:bg-slate-100' : 'opacity-60 cursor-default'
                }`}
              >
                <span className="flex items-center gap-2">
                  {t.unlocked ? (
                    <Check
                      size={14}
                      className={active === t.tier ? 'text-brand-600' : 'text-transparent'}
                      strokeWidth={3}
                    />
                  ) : (
                    <Lock size={13} className="text-slate-400" />
                  )}
                  <span className={`font-semibold ${active === t.tier ? 'text-brand-700' : 'text-slate-700'}`}>
                    Tier {t.tier}
                  </span>
                </span>
                {t.unlocked ? (
                  <span className="text-[11px] font-bold text-slate-400">
                    {t.reviews > 0 ? `${t.accuracy}%` : `${t.total} new`}
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-rose-500">
                    Locked · {t.accuracy}% / {TIER_UNLOCK_ACCURACY}%
                  </span>
                )}
              </button>
            ))}
            <div className="border-t border-slate-100 mt-1 pt-1">
              <button
                onClick={() => {
                  onChange('all');
                  setOpen(false);
                }}
                className="w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left text-sm hover:bg-slate-50 active:bg-slate-100 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Check
                    size={14}
                    className={active === 'all' ? 'text-brand-600' : 'text-transparent'}
                    strokeWidth={3}
                  />
                  <span className={`font-semibold ${active === 'all' ? 'text-brand-700' : 'text-slate-700'}`}>
                    All Unlocked
                  </span>
                </span>
                <span className="text-[11px] font-bold text-slate-400">
                  {cards.filter((c) => cardTier(c) <= tiers.reduce((m, t) => (t.unlocked ? t.tier : m), 1)).length} cards
                </span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function DeckCard({ deck, cards, mastery, onStudy, onPracticeTiers, onOpenPath, profile }: Props) {
  const [tierScope, setTierScopeState] = useState<TierScope | null>(() => getTierScope(profile, deck.name));
  function changeScope(scope: TierScope) {
    setTierScopeState(scope);
    setTierScope(profile, deck.name, scope);
  }
  const due = cards.filter((c) => c.dueAt <= Date.now()).length;
  const preview = cards.find((c) => c.frontImage || c.backImage);
  const tier = masteryTier(mastery);
  const hasTiers = onPracticeTiers !== undefined && computeTiers(cards).length > 1;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden card-enter">
      <div className="flex items-center gap-3 p-4">
        {preview ? (
          <div className="w-[52px] h-[52px] rounded-xl overflow-hidden bg-slate-100 shrink-0">
            <CardImage src={preview.frontImage || preview.backImage} className="w-full h-full object-cover" profile={profile} />
          </div>
        ) : null}
        <div className="flex-1 min-w-0">
          <h3 className="font-bold text-slate-800 truncate">{deck.name}</h3>
          <p className="text-xs text-slate-500">
            {cards.length} cards{due > 0 ? ` · ${due} due` : ' · all caught up'}
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`text-[10px] font-bold rounded-full px-2 py-0.5 ${tier.softBg} ${tier.text}`}>{tier.label}</span>
            {deck.tags.slice(0, 2).map((t) => (
              <span key={t} className="text-[10px] bg-brand-50 text-brand-600 font-semibold rounded-full px-2 py-0.5">
                {t}
              </span>
            ))}
            {deck.tags.length > 2 && <span className="text-[10px] text-slate-400">+{deck.tags.length - 2}</span>}
          </div>
        </div>
        {hasTiers && <TierPickerMenu cards={cards} scope={tierScope} onChange={changeScope} />}
        <MasteryRing pct={mastery} />
      </div>
      <button
        onClick={onStudy}
        disabled={cards.length === 0}
        className="w-full bg-brand-50 active:bg-brand-100 disabled:opacity-50 text-brand-700 font-bold text-sm py-3 flex items-center justify-center gap-1.5 transition-colors border-t border-slate-100"
      >
        <Play size={15} fill="currentColor" /> Study this deck
      </button>
      {onOpenPath && (
        <button
          onClick={onOpenPath}
          className="w-full bg-white active:bg-brand-50 text-brand-700 font-bold text-sm py-2.5 flex items-center justify-center gap-1.5 transition-colors border-t border-slate-100"
        >
          <Award size={15} /> Learning path
        </button>
      )}
    </div>
  );
}
