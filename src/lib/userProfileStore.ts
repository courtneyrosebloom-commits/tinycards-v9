import type { DailyStat, DeckProgressEntry, DisplaySettings, LearningCurvePoint, ProfileId } from './types';
import { MAX_STRENGTH } from './types';
import { getAllCards, getAllStats, getSettings } from './db';
import { computeTiers, maxUnlockedTier } from './tiers';
import { hydrateFromCloudFirst, syncProgressWithSupabase } from './supabaseSync';
import type { HydrationResult } from './supabaseSync';

/**
 * Single source of truth for a profile's complete record ('CB' / 'Guest').
 *
 * Supabase (public.user_progress) is the primary live store; IndexedDB is an
 * offline fallback only. loadUserProfile() hydrates from the cloud before the
 * app renders, and pushUserProfile() uploads after every meaningful change
 * (card answered, session complete, returning home, display settings change).
 */

export interface UserProfileRecord {
  profile: ProfileId;
  /** Per-card mastery: strength, accuracy, reps, intervals, due dates. */
  cardsState: Record<string, import('./types').ReviewState>;
  /** Completion %, accuracy and tier unlock status per deck/pack. */
  deckProgress: Record<string, DeckProgressEntry>;
  /** Daily accuracy-trend points derived from the review history. */
  learningCurves: LearningCurvePoint[];
  /** Daily review history (xp / reviewed / correct per day). */
  stats: DailyStat[];
  displaySettings: DisplaySettings;
  xp: number;
  streak: number;
  lastStudyDate?: string;
}

export interface LoadUserProfileResult {
  profile: ProfileId;
  /** 'cloud' = hydrated from Supabase; 'local' = offline/error, IndexedDB used. */
  source: 'cloud' | 'local';
  status: HydrationResult['status'];
  message: string;
  learnedCards: number;
  record: UserProfileRecord;
}

export interface PushUserProfileResult {
  ok: boolean;
  pushed: boolean;
  message: string;
}

export function accuracyPct(correct: number, reviewed: number): number {
  return reviewed > 0 ? Math.round((correct / reviewed) * 100) : 0;
}

/** Completion %, accuracy and highest unlocked tier for every deck. */
export function buildDeckProgress(cards: import('./types').Card[]): Record<string, DeckProgressEntry> {
  const byDeck = new Map<string, import('./types').Card[]>();
  for (const c of cards) {
    const list = byDeck.get(c.deck) ?? [];
    list.push(c);
    byDeck.set(c.deck, list);
  }
  const out: Record<string, DeckProgressEntry> = {};
  for (const [deck, deckCards] of byDeck) {
    const reviewed = deckCards.reduce((t, c) => t + (c.reviewCount ?? 0), 0);
    const correct = deckCards.reduce((t, c) => t + (c.correctCount ?? 0), 0);
    out[deck] = {
      cards: deckCards.length,
      reviewed,
      mastery:
        deckCards.length === 0
          ? 0
          : Math.round(
              (deckCards.reduce((t, c) => t + (c.strength ?? 0), 0) / (deckCards.length * MAX_STRENGTH)) * 100
            ),
      accuracy: accuracyPct(correct, reviewed),
      maxUnlockedTier: maxUnlockedTier(computeTiers(deckCards)),
    };
  }
  return out;
}

/** Daily accuracy-trend points (newest last) from the review history. */
export function buildLearningCurves(stats: DailyStat[]): LearningCurvePoint[] {
  return [...stats]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({
      date: s.date,
      xp: s.xp ?? 0,
      reviewed: s.reviewed ?? 0,
      correct: s.correct ?? 0,
      accuracy: accuracyPct(s.correct ?? 0, s.reviewed ?? 0),
    }));
}

export async function buildUserProfileRecord(profile: ProfileId): Promise<UserProfileRecord> {
  const [cards, stats, settings] = await Promise.all([getAllCards(profile), getAllStats(profile), getSettings(profile)]);
  const cardsState: Record<string, import('./types').ReviewState> = {};
  for (const c of cards) {
    cardsState[c.id] = {
      strength: c.strength ?? 0,
      reviewCount: c.reviewCount ?? 0,
      correctCount: c.correctCount ?? 0,
      ease: c.ease ?? 2.5,
      intervalDays: c.intervalDays ?? 0,
      reps: c.reps ?? 0,
      dueAt: c.dueAt,
      lastReviewedAt: c.lastReviewedAt,
      updatedAt: c.updatedAt,
    };
  }
  return {
    profile,
    cardsState,
    deckProgress: buildDeckProgress(cards),
    learningCurves: buildLearningCurves(stats),
    stats,
    displaySettings: {
      themeHex: settings.themeHex ?? '',
      displayMode: settings.displayMode ?? 'light',
      customShadeIndex: settings.customTier ?? 1,
    },
    xp: settings.xp ?? 0,
    streak: settings.streak ?? 0,
    lastStudyDate: settings.lastStudyDate,
  };
}

/**
 * Fetch and hydrate the profile's record from Supabase BEFORE the app renders
 * zeroed stats. When offline or unreachable, the IndexedDB snapshot is used
 * instead so everything keeps working offline.
 */
export async function loadUserProfile(profile: ProfileId): Promise<LoadUserProfileResult> {
  let hydration: HydrationResult;
  try {
    hydration = await hydrateFromCloudFirst(profile);
  } catch (e) {
    hydration = {
      profile,
      status: 'error',
      message: e instanceof Error ? e.message : 'Could not load cloud progress.',
      learnedCards: 0,
    };
  }
  const record = await buildUserProfileRecord(profile);
  return {
    profile,
    source: hydration.status === 'error' ? 'local' : 'cloud',
    status: hydration.status,
    message: hydration.message,
    learnedCards: hydration.learnedCards,
    record,
  };
}

// ---------- Push (upload) with light debouncing ----------

const PUSH_DEBOUNCE_MS = 1500;

let lastPushAt = 0;
let pushInFlight: Promise<PushUserProfileResult> | null = null;
let trailingQueued: ProfileId | null = null;

async function doPush(profile: ProfileId): Promise<PushUserProfileResult> {
  try {
    const res = await syncProgressWithSupabase(profile);
    lastPushAt = Date.now();
    if (res.skipped) {
      return { ok: true, pushed: false, message: res.reason ?? 'Offline — saved on this device.' };
    }
    return { ok: true, pushed: true, message: 'Progress saved to cloud' };
  } catch (e) {
    return { ok: false, pushed: false, message: e instanceof Error ? e.message : 'Cloud save failed' };
  }
}

/**
 * Push the profile's current record to Supabase. Fire-and-forget safe: it
 * never throws, coalesces rapid triggers (e.g. fast card answers) into one
 * upload with a trailing pass, and degrades to local-only while offline.
 */
export async function pushUserProfile(
  profile: ProfileId,
  _opts: { reason?: string } = {}
): Promise<PushUserProfileResult> {
  if (pushInFlight) {
    trailingQueued = profile;
    return pushInFlight;
  }
  const since = Date.now() - lastPushAt;
  if (since < PUSH_DEBOUNCE_MS) {
    trailingQueued = profile;
    return { ok: true, pushed: false, message: 'Queued' };
  }
  pushInFlight = doPush(profile).finally(() => {
    pushInFlight = null;
    const queued = trailingQueued;
    trailingQueued = null;
    if (queued) setTimeout(() => void pushUserProfile(queued), 50);
  });
  return pushInFlight;
}
