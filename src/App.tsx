import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Layers,
  Settings as SettingsIcon,
  BarChart3,
  Flame,
  Zap,
  RefreshCw,
  Plus,
  WifiOff,
  Cloud,
  Search,
  Play,
  Target,
  Users,
  Package,
  BookOpen,
  Map as MapIcon,
} from 'lucide-react';
import type { Card, CardPack, DeckInfo, InputMode, SessionMode } from '@/lib/types';
import { DEFAULT_PUBLISHED_TIERED_CSV_URL, MAX_STRENGTH } from '@/lib/types';
import { getAllCards, getSettings, getAllPacks, putPack, deletePack } from '@/lib/db';
import { deckMasteryPct, masteryLevel, pickWeakest } from '@/lib/srs';
import { DeckCard, MasteryRing } from '@/components/DeckCard';
import { StudySession } from '@/components/StudySession';
import { SessionStart } from '@/components/SessionStart';
import { SettingsScreen, SettingsErrorBoundary } from '@/components/SettingsScreen';
import { StatsScreen } from '@/components/StatsScreen';
import { LearningPathScreen } from '@/components/TierRoadmap';
import { CardEditor } from '@/components/CardEditor';
import { CardBrowser } from '@/components/CardBrowser';
import { CustomPacksScreen } from '@/components/CustomPacksScreen';
import { ProfilePicker } from '@/components/ProfilePicker';
import { syncFromCsv, fetchCsv } from '@/lib/sync';
import { filterToUnlockedTiers, computeTiers, cardTier, getTierScope } from '@/lib/tiers';
import { getActiveProfile, setActiveProfile, PROFILES } from '@/lib/profile';
import type { ProfileId } from '@/lib/profile';
import { triggerUnifiedSync } from '@/lib/unifiedSync';
import { loadUserProfile } from '@/lib/userProfileStore';
import { applyTheme, settingsThemeHex } from '@/lib/theme';

type Tab = 'home' | 'path' | 'packs' | 'stats' | 'settings';

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [pathDeck, setPathDeck] = useState<string | undefined>();
  const [cards, setCards] = useState<Card[]>([]);
  const [settings, setSettingsState] = useState<Awaited<ReturnType<typeof getSettings>> | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [studying, setStudying] = useState<{ cards: Card[]; mode: SessionMode; inputMode: InputMode; title?: string } | null>(null);
  const [sessionStart, setSessionStart] = useState<{ cards: Card[]; title: string } | null>(null);
  const [browsing, setBrowsing] = useState<Card[] | null>(null);
  const [packs, setPacks] = useState<CardPack[]>([]);
  const [editing, setEditing] = useState<Card | 'new' | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncError, setSyncError] = useState(false);
  const [activeProfile, setActiveProfileState] = useState<ProfileId>(() => getActiveProfile());
  const [loaded, setLoaded] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [hydrationNote, setHydrationNote] = useState<string | null>(null);
  const [hydrationLearned, setHydrationLearned] = useState(0);
  const [showProfilePicker, setShowProfilePicker] = useState(() => !sessionStorage.getItem('tinydeck.profileSelected'));
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const cloudAttemptedRef = useRef<Set<ProfileId>>(new Set());
  const activeProfileRef = useRef(activeProfile);
  activeProfileRef.current = activeProfile;

  const refresh = useCallback(async (profile?: ProfileId) => {
    const p = profile ?? getActiveProfile();
    const [c, s, pk] = await Promise.all([getAllCards(p), getSettings(p), getAllPacks(p)]);
    setCards(c);
    setSettingsState(s);
    setPacks(pk);
    setLoaded(true);
    return { cards: c, settings: s };
  }, []);

  // Cloud-first hydration: ALWAYS query the cloud row for this profile and
  // await it BEFORE rendering deck percentages or uploading anything, so an
  // empty local state can never overwrite cloud progress. After restoring,
  // re-pull the sheet (defaulting to the published tiered master CSV) and
  // merge it with the restored review states so rings/tiers show correctly.
  const hydrateProfile = useCallback(
    async (profile: ProfileId) => {
      setHydrated(false);
      setHydrationNote(null);
      setHydrationLearned(0);
      const result = await loadUserProfile(profile);
      const s = await getSettings(profile);
      const sheetUrl = (s.sheetsCsvUrl || DEFAULT_PUBLISHED_TIERED_CSV_URL).trim();
      if (result.status !== 'error' && navigator.onLine && sheetUrl) {
        try {
          const csv = await fetchCsv(sheetUrl);
          await syncFromCsv(csv, undefined, profile);
        } catch {
          // Hydration already restored local state; sheet refresh can retry later.
        }
      }
      await refresh(profile);
      setHydrated(true);
      setHydrationNote(result.message);
      setHydrationLearned(result.learnedCards);
      if (result.status === 'restored') {
        setTimeout(() => setHydrationNote((n) => (n === result.message ? null : n)), 6000);
      }
      return result;
    },
    [refresh]
  );

  // Apply the profile's theme color whenever settings change.
  useEffect(() => {
    applyTheme(settingsThemeHex(settings), settings?.displayMode ?? 'light', settings?.customTier ?? 1);
  }, [settings]);

  const doSheetSync = useCallback(async () => {
    const p = activeProfileRef.current;
    setSyncing(true);
    setSyncError(false);
    try {
      const current = await getSettings(p);
      const csv = await fetchCsv(current.sheetsCsvUrl);
      const result = await syncFromCsv(csv, undefined, p);
      setSyncMsg(`Sheets sync complete: ${result.added} new, ${result.updated} updated`);
      await refresh(p);
    } catch (error) {
      setSyncError(true);
      setSyncMsg(error instanceof Error ? error.message : 'Sheets sync failed.');
    } finally {
      setSyncing(false);
    }
  }, [refresh]);

  const doCloudSync = useCallback(
    async (silent: boolean, profile?: ProfileId) => {
      const p = profile ?? activeProfileRef.current;
      setCloudSyncing(true);
      try {
        const res = await triggerUnifiedSync({
          profile: p,
          silent,
          onStatus: (message, error) => {
            if (message === null) {
              setSyncMsg(null);
              return;
            }
            setSyncError(Boolean(error));
            setSyncMsg(message);
          },
        });
        await refresh(p);
        return res;
      } finally {
        setCloudSyncing(false);
      }
    },
