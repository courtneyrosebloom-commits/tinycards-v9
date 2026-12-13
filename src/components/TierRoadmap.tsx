import { useEffect, useMemo } from 'react';
import { GitBranch, Lock, Medal, Star, Trophy } from 'lucide-react';
import type { Card, DeckInfo, ProfileId } from '@/lib/types';
import { MAX_STRENGTH } from '@/lib/types';
import { cardTier, computeTiers, TIER_MIN_ANSWERS, TIER_UNLOCK_ACCURACY } from '@/lib/tiers';
import { CardImage } from '@/components/CardImage';

interface Props {
  decks: DeckInfo[];
  cards: Card[];
  profile?: ProfileId;
  selectedDeck?: string;
  onDeckChange: (deck: string) => void;
  onPractice: (cards: Card[], title: string) => void;
}

interface PathNodeData {
  id: string;
  label: string;
  description: string;
  cards: Card[];
  pct: number;
  reviews: number;
  unlocked: boolean;
  icon: 'medal' | 'star' | 'branch' | 'trophy';
}

function nodeStats(cards: Card[]): { pct: number; reviews: number } {
  const reviews = cards.reduce((total, card) => total + (card.reviewCount ?? 0), 0);
  const correct = cards.reduce((total, card) => total + (card.correctCount ?? 0), 0);
  const strength = cards.length === 0 ? 0 : cards.reduce((total, card) => total + (card.strength ?? 0), 0) / cards.length;
  return { pct: reviews > 0 ? Math.round((correct / reviews) * 100) : Math.round((strength / MAX_STRENGTH) * 100), reviews };
}

function statusColor(pct: number): string {
  if (pct >= 100) return '#EAB308';
  if (pct >= 70) return '#22C55E';
  if (pct >= 35) return '#F97316';
  return '#EF4444';
}

function branchCards(cards: Card[], label: string): Card[] {
  const needle = label.toLowerCase();
  return cards.filter((card) => card.tags.some((tag) => tag.toLowerCase().includes(needle)));
}

function previewCards(cards: Card[]): Card[] {
  return cards.filter((card) => card.frontImage || card.backImage).slice(0, 3);
}

function NodeIcon({ node }: { node: PathNodeData }) {
  if (!node.unlocked) return <Lock size={19} />;
  if (node.icon === 'trophy') return <Trophy size={21} />;
  if (node.icon === 'branch') return <GitBranch size={21} />;
  if (node.icon === 'star') return <Star size={21} fill="currentColor" />;
  return <Medal size={21} />;
}

function PathNode({ node, index, profile, onPractice }: { node: PathNodeData; index: number; profile?: ProfileId; onPractice: (cards: Card[], title: string) => void }) {
  const color = statusColor(node.pct);
  const previews = previewCards(node.cards);
  const direction = index % 2 === 0 ? 'flex-row' : 'flex-row-reverse';
  const align = index % 2 === 0 ? 'text-right' : 'text-left';
  const previewAlign = index % 2 === 0 ? 'justify-end' : 'justify-start';
  const fill = Math.min(node.pct, 100);
  return (
    <div className={'flex items-center gap-3 ' + direction}>
      <div className="w-[calc(50%-30px)] min-w-0">
        <div className={'surface-card border-soft rounded-2xl border p-3 shadow-sm ' + align}>
          <p className="text-[10px] uppercase tracking-wide font-extrabold text-muted">{node.label}</p>
          <p className="text-xs text-body leading-relaxed mt-1">{node.description}</p>
          {previews.length > 0 && (
            <div className={'flex gap-1.5 mt-2 ' + previewAlign}>
              {previews.map((card) => (
                <div key={card.id} className="w-9 h-9 rounded-lg overflow-hidden surface-inset border-soft border" title={card.frontText}>
                  <CardImage src={card.frontImage || card.backImage} className="w-full h-full object-cover" profile={profile} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <button
        type="button"
        disabled={!node.unlocked || node.cards.length === 0}
        onClick={() => onPractice(node.cards, node.label)}
        className={'relative z-10 shrink-0 w-[60px] h-[60px] rounded-full border-4 border-white shadow-lg flex items-center justify-center text-white transition-transform ' + (node.unlocked ? 'active:scale-95 hover:scale-105' : 'opacity-70')}
        style={{ background: 'linear-gradient(to top, ' + color + ' ' + fill + '%, #CBD5E1 ' + fill + '%)' }}
        aria-label={node.label + ': ' + node.pct + '%'}
      >
        <span className="w-10 h-10 rounded-full bg-black/10 flex items-center justify-center"><NodeIcon node={node} /></span>
      </button>
      <div className="w-[calc(50%-30px)] min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color }}>
          <span>{node.pct}%</span>
          {node.reviews > 0 && <span className="text-[10px] font-semibold text-muted">{node.reviews} reviews</span>}
        </div>
      </div>
    </div>
  );
}

function Connector({ active }: { active: boolean }) {
  return <div className="mx-auto h-8 w-1 rounded-full" style={{ backgroundColor: active ? '#22C55E' : '#CBD5E1' }} />;
}

export function LearningPathScreen({ decks, cards, profile, selectedDeck, onDeckChange, onPractice }: Props) {
  const deckName = selectedDeck && decks.some((deck) => deck.name === selectedDeck) ? selectedDeck : decks[0]?.name ?? '';
  useEffect(() => {
    if (deckName && deckName !== selectedDeck) onDeckChange(deckName);
  }, [deckName, onDeckChange, selectedDeck]);

  const deckCards = useMemo(() => cards.filter((card) => card.deck === deckName), [cards, deckName]);
  const tiers = useMemo(() => computeTiers(deckCards), [deckCards]);
  const tierMap = useMemo(() => new Map(tiers.map((tier) => [tier.tier, tier])), [tiers]);
  const hasBranches = branchCards(deckCards, 'APA').length > 0 && branchCards(deckCards, 'INPEX').length > 0;

  const linearNodes = tiers.map((tier, index): PathNodeData => {
    const tierCards = deckCards.filter((card) => cardTier(card) === tier.tier);
    const stats = nodeStats(tierCards);
    return {
      id: 'tier-' + tier.tier,
      label: 'Level ' + tier.tier,
      description: index === 0 ? 'Intro symbols and core recognition.' : 'Difficulty ' + tier.tier + ': build reliable recall and speed.',
      cards: tierCards,
      pct: stats.pct,
      reviews: stats.reviews,
      unlocked: tier.unlocked,
      icon: tier.tier === tiers.length ? 'trophy' : tier.tier === 1 ? 'star' : 'medal',
    };
  });

  const branchNodes = ['APA', 'INPEX'].map((label): PathNodeData => {
    const cardsForBranch = branchCards(deckCards, label);
    const stats = nodeStats(cardsForBranch);
    const parent = tierMap.get(Math.max(1, Math.min(2, tiers[tiers.length - 1]?.tier ?? 1)));
    return {
      id: label.toLowerCase(),
      label,
      description: label + ' client standard and niche symbol practice.',
      cards: cardsForBranch,
      pct: stats.pct,
      reviews: stats.reviews,
      unlocked: Boolean(parent?.unlocked),
      icon: 'branch',
    };
  });

  const mergeCards = deckCards.filter((card) => cardTier(card) >= 3 && !card.tags.some((tag) => /apa|inpex/i.test(tag)));
  const mergeCardsForStats = mergeCards.length > 0 ? mergeCards : branchNodes.flatMap((node) => node.cards);
  const mergeStats = nodeStats(mergeCardsForStats);
  const mergeUnlocked = branchNodes.every((node) => node.reviews >= TIER_MIN_ANSWERS && node.pct >= TIER_UNLOCK_ACCURACY);
  const mergeNode: PathNodeData = {
    id: 'comparison',
    label: 'Cross-client capstone',
    description: 'Compare standards once both branches reach 90% accuracy.',
    cards: mergeCardsForStats,
    pct: mergeStats.pct,
    reviews: mergeStats.reviews,
    unlocked: mergeUnlocked,
    icon: 'trophy',
  };

  if (!deckName) {
    return (
      <div className="surface-card border-soft rounded-3xl border p-8 text-center">
        <GitBranch size={34} className="mx-auto text-faint" />
        <h2 className="font-extrabold text-strong mt-3">Your learning path</h2>
        <p className="text-sm text-muted mt-1">Load a deck to see its milestones.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-6">
      <div className="rounded-3xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-brand-100/60 px-5 py-5 shadow-sm">
        <p className="text-[11px] uppercase tracking-[0.18em] font-extrabold text-brand-600">Learning path</p>
        <div className="flex items-end justify-between gap-3 mt-1">
          <div>
            <h2 className="text-2xl font-extrabold text-strong tracking-tight">{deckName}</h2>
            <p className="text-sm text-muted mt-1">Follow the milestones, fill each level, and unlock what comes next.</p>
          </div>
          <div className="rounded-2xl bg-white/80 border border-brand-100 px-3 py-2 text-center shrink-0">
            <div className="text-lg font-extrabold text-brand-600">{nodeStats(deckCards).pct}%</div>
            <div className="text-[10px] uppercase font-bold text-muted">overall</div>
          </div>
        </div>
        <select value={deckName} onChange={(event) => onDeckChange(event.target.value)} className="mt-4 w-full rounded-xl border border-brand-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-brand-500">
          {decks.map((deck) => <option key={deck.name} value={deck.name}>{deck.name}</option>)}
        </select>
      </div>

      <div className="surface-card border-soft rounded-3xl border px-3 py-5 shadow-sm">
        {hasBranches ? (
          <>
            <PathNode node={linearNodes[0]} index={0} profile={profile} onPractice={onPractice} />
            <Connector active={linearNodes[0]?.unlocked ?? false} />
            {linearNodes.length > 1 && <PathNode node={linearNodes[1]} index={1} profile={profile} onPractice={onPractice} />}
            <Connector active={branchNodes.every((node) => node.unlocked)} />
            <div className="grid grid-cols-2 gap-3 relative">
              <div className="absolute left-1/2 top-0 h-3 w-1 -translate-x-1/2 rounded-full bg-slate-300" />
              {branchNodes.map((node, index) => <PathNode key={node.id} node={node} index={index} profile={profile} onPractice={onPractice} />)}
            </div>
            <Connector active={mergeUnlocked} />
            <PathNode node={mergeNode} index={2} profile={profile} onPractice={onPractice} />
          </>
        ) : linearNodes.length > 0 ? (
          linearNodes.map((node, index) => (
            <div key={node.id}>
              <PathNode node={node} index={index} profile={profile} onPractice={onPractice} />
              {index < linearNodes.length - 1 && <Connector active={node.unlocked} />}
            </div>
          ))
        ) : (
          <p className="text-sm text-muted text-center py-8">This deck has no levels yet.</p>
        )}
      </div>

      <div className="surface-inset border-soft rounded-2xl border px-4 py-3 text-xs text-muted leading-relaxed">
        <span className="font-extrabold text-body">Water-fill guide.</span> Red means new or low recall, orange is developing, green is strong, and gold marks a fully mastered level. A locked node opens after its prerequisite is ready.
      </div>
    </div>
  );
}
