import type { Card } from './types';

/** A tier unlocks when the previous tier reaches this accuracy... */
export const TIER_UNLOCK_ACCURACY = 90;
/** ...across at least this many answered reviews, so one lucky card can't unlock everything. */
export const TIER_MIN_ANSWERS = 4;

export type TierScope = number | 'all';

export function cardTier(c: Card): number {
  const d = c.difficulty;
  return typeof d === 'number' && Number.isFinite(d) && d >= 1 ? Math.floor(d) : 1;
}

export interface TierInfo {
  tier: number;
  total: number;
  reviews: number;
  correct: number;
  accuracy: number; // 0-100
  unlocked: boolean;
}

/**
 * Per-tier accuracy from the profile's review history, with the unlock chain:
 * tier 1 is always open; tier N opens when tier N-1 hits TIER_UNLOCK_ACCURACY
 * over at least TIER_MIN_ANSWERS reviews.
 */
export function computeTiers(cards: Card[]): TierInfo[] {
  const byTier = new Map<number, { total: number; reviews: number; correct: number }>();
  for (const c of cards) {
    const t = cardTier(c);
    const e = byTier.get(t) ?? { total: 0, reviews: 0, correct: 0 };
    e.total += 1;
    e.reviews += c.reviewCount ?? 0;
    e.correct += c.correctCount ?? 0;
    byTier.set(t, e);
  }
  const out: TierInfo[] = [];
  let prevPassed = true;
  for (const tier of [...byTier.keys()].sort((a, b) => a - b)) {
    const e = byTier.get(tier)!;
    const accuracy = e.reviews > 0 ? Math.round((e.correct / e.reviews) * 100) : 0;
    const unlocked: boolean = prevPassed;
    out.push({ tier, total: e.total, reviews: e.reviews, correct: e.correct, accuracy, unlocked });
    prevPassed = unlocked && accuracy >= TIER_UNLOCK_ACCURACY && e.reviews >= TIER_MIN_ANSWERS;
  }
  return out;
}

export function maxUnlockedTier(tiers: TierInfo[]): number {
  return tiers.reduce((m, t) => (t.unlocked ? t.tier : m), 1);
}

/** Keep only cards up to each deck's unlocked tier, so general sessions don't dump every difficulty at once. */
export function filterToUnlockedTiers(cards: Card[]): Card[] {
  const byDeck = new Map<string, Card[]>();
  for (const c of cards) {
    const list = byDeck.get(c.deck);
    if (list) list.push(c);
    else byDeck.set(c.deck, [c]);
  }
  const out: Card[] = [];
  for (const list of byDeck.values()) {
    const max = maxUnlockedTier(computeTiers(list));
    for (const c of list) if (cardTier(c) <= max) out.push(c);
  }
  return out;
}

const scopeKey = (profile: string, deck: string) => `tinydeck.tier.${profile}::${deck}`;

/** Remembered practice scope for a deck+profile; null means "default to the highest unlocked tier". */
export function getTierScope(profile: string | undefined, deck: string): TierScope | null {
  try {
    const raw = window.localStorage.getItem(scopeKey(profile ?? 'CB', deck));
    if (raw === 'all') return 'all';
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 1) return Math.floor(n);
  } catch {
    // localStorage unavailable (private mode) — fall back to the default scope
  }
  return null;
}

export function setTierScope(profile: string | undefined, deck: string, scope: TierScope): void {
  try {
    window.localStorage.setItem(scopeKey(profile ?? 'CB', deck), String(scope));
  } catch {
    // best effort only
  }
}
