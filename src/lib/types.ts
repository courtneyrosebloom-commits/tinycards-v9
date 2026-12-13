export type CardSide = 'front' | 'back';

export interface Card {
  id: string;
  deck: string;
  tags: string[];
  frontText: string;
  frontImage?: string; // URL, blob key, or raw SVG string
  backText: string;
  backImage?: string;
  hint?: string;
  /** Difficulty tier from the CSV's difficulty/level/tier column (default 1). */
  difficulty?: number;
  // Memory model
  strength: number; // 0-5
  reviewCount: number;
  correctCount: number;
  ease: number; // SM-2 ease factor
  intervalDays: number;
  reps: number;
  dueAt: number; // epoch ms
  lastReviewedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export interface DeckInfo {
  name: string;
  tags: string[];
  category: string; // derived: first tag or "General"
}

export interface ImageBlob {
  key: string; // "img-<cardId>-<side>" or hash of URL
  blob: Blob;
  url?: string; // original source URL for cache invalidation
  fetchedAt: number;
}

export interface DailyStat {
  date: string; // YYYY-MM-DD
  xp: number;
  reviewed: number;
  correct: number;
}

export type ProfileId = 'CB' | 'Guest';

export interface ReviewState {
  strength: number;
  reviewCount: number;
  correctCount: number;
  ease: number;
  intervalDays: number;
  reps: number;
  dueAt: number;
  lastReviewedAt?: number;
  updatedAt?: number;
}

export interface ProfileReviewRecord extends ReviewState {
  key: string; // "<profile>::<cardId>"
  profile: ProfileId;
  cardId: string;
}

export interface StoredDailyStat extends DailyStat {
  key: string; // "<profile>::<date>"
  profile: ProfileId;
}

export interface Settings {
  key: string;
  profileId?: ProfileId;
  sheetsCsvUrl: string;
  scoreSyncUrl?: string;
  lastSyncAt?: number;
  lastScoreSyncAt?: number;
  lastCloudSyncAt?: number;
  autoSync: boolean;
  lastStudyDate?: string; // YYYY-MM-DD, for streak
  streak: number;
  xp: number;
  soundEnabled?: boolean; // synthesized SFX + sparkles (per profile)
  inputMode?: InputMode; // preferred question input mode (per profile)
  themeHex?: string; // per-profile accent color, e.g. '#7C3AED' (empty = default)
  displayMode?: DisplayMode; // per-profile display mode (default 'light')
  customTier?: 1 | 2 | 3 | 4; // custom mode: which of the 4 hue swatches
}

/** Display mode for the whole app look; see src/lib/theme.ts. */
export type DisplayMode = 'light' | 'dark' | 'medium' | 'custom';

/**
 * Published tiered master deck CSV, used when a fresh browser has no saved
 * sheet link yet. Overridable any time in Settings.
 */
export const DEFAULT_PUBLISHED_TIERED_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSKj3egDKkW_Kr7wcZ61v2T-PcjqYZmbo5_p_4rf4pKuSnwLg8xuK7Rkz6z-vyTBEAJjGaqqSvhnQ9H/pub?gid=0&single=true&output=csv';

export const DEFAULT_SHEETS_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vSKj3egDKkW_Kr7wcZ61v2T-PcjqYZmbo5_p_4rf4pKuSnwLg8xuK7Rkz6z-vyTBEAJjGaqqSvhnQ9H/pub?gid=0&single=true&output=csv';

export type ChallengeType =
  | 'flip'
  | 'mc-text'
  | 'mc-image-to-name'
  | 'mc-name-to-image'
  | 'recall'
  | 'type-in'
  | 'multi-select-2';

/** Question input mode chosen before or during a study session. */
export type InputMode = 'mixed' | 'mc' | 'type' | 'select2';

export const INPUT_MODES: { id: InputMode; label: string; description: string }[] = [
  { id: 'mixed', label: 'Mixed', description: 'A blend of flips, multiple choice, typing and 2-of-6 challenges.' },
  { id: 'mc', label: 'Multiple Choice', description: 'Pick the right answer from the options shown.' },
  { id: 'type', label: 'Type-In', description: 'Type the exact answer — case and spacing don’t matter.' },
  { id: 'select2', label: 'Select 2 of 6', description: 'Six options, two are correct — select both to pass.' },
];

export type SessionMode = 'short' | 'standard' | 'clear';

export interface CardPack {
  id: string;
  name: string;
  cardIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface StudyResult {
  correct: boolean;
}

export const MAX_STRENGTH = 5;

/** Completion/accuracy/unlock status for one deck, stored inside cloud stats. */
export interface DeckProgressEntry {
  cards: number;
  reviewed: number;
  mastery: number; // 0-100 completion
  accuracy: number; // 0-100
  maxUnlockedTier: number;
}

/** One day of the accuracy-trend curve, stored inside cloud stats. */
export interface LearningCurvePoint {
  date: string; // YYYY-MM-DD
  xp: number;
  reviewed: number;
  correct: number;
  accuracy: number; // 0-100
}

/** Per-profile look & feel, stored inside cloud stats. */
export interface DisplaySettings {
  themeHex: string; // '' = app default
  displayMode: DisplayMode;
  customShadeIndex: 1 | 2 | 3 | 4;
}
