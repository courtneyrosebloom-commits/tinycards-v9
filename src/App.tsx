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
import { DEFAULT_PUBLISHED_TIERED_CSV_URL, DEFAULT_SHEETS_CSV_URL, MAX_STRENGTH } from '@/lib/types';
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
import { hydrateFromCloudFirst, syncProgressWithSupabase } from '@/lib/supabaseSync';
import { triggerUnifiedSync } from '@/lib/unifiedSync';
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
  const cloudRunningRef = useRef(false);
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
      const result = await hydrateFromCloudFirst(profile);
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
    [refresh]
  );

  useEffect(() => {
    void hydrateProfile(activeProfile);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cloud upload-sync once per profile, only AFTER cloud-first hydration has
  // finished (so a fresh browser merges instead of uploading empty state).
  useEffect(() => {
    if (!loaded || !hydrated || !online) return;
    if (cloudAttemptedRef.current.has(activeProfile)) return;
    cloudAttemptedRef.current.add(activeProfile);
    void doCloudSync(true, activeProfile);
  }, [loaded, hydrated, online, activeProfile, doCloudSync]);

  // Event-driven unified sync: on profile select / app open, on returning to
  // the Decks home view, and on exiting or completing a study session (via the
  // studying flag). Rapid triggers coalesce inside triggerUnifiedSync.
  useEffect(() => {
    if (!loaded || !hydrated) return;
    void doCloudSync(true, activeProfile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile, tab === 'home', studying, loaded, hydrated]);

  const decks = useMemo<DeckInfo[]>(() => {
    const map = new Map<string, DeckInfo>();
    for (const c of cards) {
      const d = map.get(c.deck) || { name: c.deck, tags: [], category: 'General' };
      for (const t of c.tags) if (!d.tags.includes(t)) d.tags.push(t);
      map.set(c.deck, d);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [cards]);

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const c of cards) for (const t of c.tags) s.add(t);
    return [...s].sort();
  }, [cards]);

  // Most recently studied deck for the "Continue Studying" quick-launch card.
  const lastStudied = useMemo(() => {
    const reviewed = cards.filter((c) => c.lastReviewedAt);
    if (reviewed.length === 0) return null;
    const mostRecent = reviewed.reduce((a, b) => ((b.lastReviewedAt ?? 0) > (a.lastReviewedAt ?? 0) ? b : a));
    const deckCards = cards.filter((c) => c.deck === mostRecent.deck);
    return { name: mostRecent.deck, cards: deckCards, mastery: deckMasteryPct(deckCards) };
  }, [cards]);

  const filteredCards = useMemo(
    () =>
      cards.filter((c) => {
        if (activeTag && !c.tags.includes(activeTag)) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          c.frontText.toLowerCase().includes(q) ||
          c.backText.toLowerCase().includes(q) ||
          c.deck.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        );
      }),
    [cards, search, activeTag]
  );

  // Default sessions practice only unlocked difficulty tiers; "Browse" still shows everything.
  const unlockedCards = useMemo(() => filterToUnlockedTiers(filteredCards), [filteredCards]);

  async function switchProfile(next: ProfileId) {
    if (next === activeProfileRef.current) {
      setShowProfilePicker(false);
      sessionStorage.setItem('tinydeck.profileSelected', 'true');
      return;
    }
    setActiveProfile(next);
    activeProfileRef.current = next;
    setActiveProfileState(next);
    setLoaded(false);
    setCards([]);
    setSettingsState(null);
    setSyncMsg(null);
    cloudAttemptedRef.current.delete(next);
    setShowProfilePicker(false);
    sessionStorage.setItem('tinydeck.profileSelected', 'true');
    await hydrateProfile(next);
  }

  function openProfilePicker() {
    setShowProfilePicker(true);
  }

  function onProfileSelect(profile: ProfileId) {
    switchProfile(profile);
  }

  if (showProfilePicker) {
    return (
      <ProfilePicker
        onSelect={onProfileSelect}
        onSwitch={openProfilePicker}
        isInitialLoad={!sessionStorage.getItem('tinydeck.profileSelected')}
      />
    );
  }

  if (!settings || !hydrated) {
    return (
      <div className="min-h-screen bg-brand-50 flex flex-col items-center justify-center gap-3">
        <RefreshCw className="animate-spin text-brand-500" size={28} />
        <p className="text-sm text-slate-500">Loading your progress from the cloud...</p>
      </div>
    );
  }

  if (studying) {
    return (
      <StudySession
        cards={studying.cards}
        mode={studying.mode}
        initialInputMode={studying.inputMode}
        title={studying.title}
        profile={activeProfile}
        onSessionComplete={() => void doCloudSync(true)}
        onNextSession={() => void doCloudSync(true)}
        onExit={() => {
          setStudying(null);
          refresh();
        }}
      />
    );
  }

  if (sessionStart) {
    return (
      <SessionStart
        cards={sessionStart.cards}
        title={sessionStart.title}
        profile={activeProfile}
        onCancel={() => setSessionStart(null)}
        onStart={(mode, inputMode) => {
          setStudying({ cards: sessionStart.cards, mode, inputMode, title: sessionStart.title });
          setSessionStart(null);
        }}
      />
    );
  }

  const dueCount = unlockedCards.filter((c) => c.dueAt <= Date.now()).length;
  const weakest = pickWeakest(unlockedCards, 10);
  const mastered = cards.filter((c) => c.strength === MAX_STRENGTH).length;
  const totalStreak = settings.streak;

  return (
    <div className="min-h-screen bg-brand-50 pb-24 font-sans text-slate-800">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-gradient-to-b from-brand-600 to-brand-500 text-white rounded-b-3xl px-5 pt-6 pb-5 shadow-lg shadow-black/20">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <Layers className="text-amber-300" size={26} />
              TinyDeck
            </h1>
            <p className="text-brand-100 text-sm mt-0.5">
              {cards.length} cards · {decks.length} decks
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-white/15 rounded-full px-3 py-1.5">
              <Flame size={16} className="text-orange-300" />
              <span className="font-bold text-sm">{totalStreak}</span>
            </div>
            <div className="flex items-center gap-1 bg-white/15 rounded-full px-3 py-1.5">
              <Zap size={16} className="text-amber-300" />
              <span className="font-bold text-sm">{settings.xp}</span>
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs font-semibold text-brand-100">Profile</span>
          <div className="flex bg-white/15 rounded-full p-0.5" role="tablist" aria-label="Active profile">
            {PROFILES.map((p) => (
              <button
                key={p}
                role="tab"
                aria-selected={activeProfile === p}
                onClick={() => void switchProfile(p)}
                className={`text-xs font-bold rounded-full px-3.5 py-1.5 transition-colors ${
                  activeProfile === p ? 'bg-white text-brand-700 shadow-sm' : 'text-white active:bg-white/20'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <button
            onClick={openProfilePicker}
            className="ml-2 p-1.5 text-white/70 hover:text-white active:text-white/50 rounded-full transition-colors"
            aria-label="Switch profile"
          >
            <Users size={16} />
          </button>
        </div>
        {!online && (
          <div className="mt-3 flex items-center gap-1.5 text-xs bg-white/15 rounded-lg px-2.5 py-1.5 w-fit">
            <WifiOff size={13} /> Offline — everything still works
          </div>
        )}
        {hydrationNote && online && (
          <p className="mt-2 text-[11px] text-brand-100 flex items-center gap-1.5">
            <Cloud size={12} /> {hydrationNote}
            {hydrationNote === 'Synced from cloud' ? ` · ${hydrationLearned} cards learned` : ''}
          </p>
        )}
      </header>

      <main className="px-4 pt-4 max-w-lg mx-auto">
        {tab === 'home' && (
          <>
            {/* Continue Studying quick launch */}
            {lastStudied && (
              <button
                onClick={() => setSessionStart({ cards: lastStudied.cards, title: lastStudied.name })}
                className="w-full mb-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center gap-3 text-left card-enter active:bg-slate-50 transition-colors"
              >
                <MasteryRing pct={lastStudied.mastery} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-brand-600">Continue studying</span>
                  <span className="block font-bold text-slate-800 truncate">{lastStudied.name}</span>
                  <span className="block text-xs text-slate-500">Pick up where you left off</span>
                </span>
                <Play size={20} className="text-brand-500 shrink-0" fill="currentColor" />
              </button>
            )}

            {/* Search & filter */}
            <div className="flex gap-2 items-center mb-3">
              <div className="flex-1 flex items-center gap-2 bg-white rounded-xl px-3 py-2.5 shadow-sm border border-slate-200">
                <Search size={16} className="text-slate-400 shrink-0" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search cards, decks, tags..."
                  className="w-full text-sm outline-none bg-transparent"
                />
              </div>
              <button
                onClick={() => setEditing('new')}
                className="shrink-0 bg-brand-500 active:bg-brand-600 text-white rounded-xl px-3.5 py-2.5 shadow-sm flex items-center gap-1.5 text-sm font-semibold transition-colors"
              >
                <Plus size={16} /> Card
              </button>
            </div>

            {allTags.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 no-scrollbar">
                <button
                  onClick={() => setActiveTag(null)}
                  className={`shrink-0 text-xs font-semibold rounded-full px-3 py-1.5 border transition-colors ${
                    activeTag === null
                      ? 'bg-brand-500 text-white border-brand-500'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  All
                </button>
                {allTags.map((t) => (
                  <button
                    key={t}
                    onClick={() => setActiveTag(activeTag === t ? null : t)}
                    className={`shrink-0 text-xs font-semibold rounded-full px-3 py-1.5 border transition-colors ${
                      activeTag === t
                        ? 'bg-brand-500 text-white border-brand-500'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}

            {/* Study actions */}
            <div className="mt-3 space-y-2.5">
              <button
                disabled={dueCount === 0 || filteredCards.length === 0}
                onClick={() => setSessionStart({ cards: unlockedCards, title: 'Study session' })}
                className="w-full bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 active:bg-amber-500 text-slate-900 disabled:text-slate-400 font-bold rounded-2xl py-4 px-5 shadow-sm flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Play size={20} fill="currentColor" /> Study {dueCount > 0 ? `(${dueCount} due)` : ''}
                </span>
                <Target size={20} />
              </button>
              {weakest.length >= 4 && (
                <button
                  onClick={() => setSessionStart({ cards: weakest, title: 'Drill weakest cards' })}
                  className="w-full bg-white border-2 border-brand-200 active:bg-brand-50 text-brand-700 font-bold rounded-2xl py-3.5 px-5 flex items-center justify-center gap-2 transition-colors"
                >
                  <Zap size={18} /> Drill Weakest Cards
                </button>
              )}
              {filteredCards.length > 0 && (
                <button
                  onClick={() => setBrowsing(filteredCards)}
                  className="w-full bg-white border-2 border-brand-200 active:bg-brand-50 text-brand-700 font-bold rounded-2xl py-3.5 px-5 flex items-center justify-center gap-2 transition-colors"
                >
                  <BookOpen size={18} /> Browse / Study Cards
                </button>
              )}
            </div>

            {/* Unified sync (cloud + sheet in one pass) */}
            <button
              onClick={() => void doCloudSync(false)}
              disabled={cloudSyncing || syncing}
              className="mt-3 w-full text-sm text-slate-500 flex items-center justify-center gap-1.5 py-2"
            >
              <RefreshCw size={14} className={cloudSyncing || syncing ? 'animate-spin' : ''} />
              {cloudSyncing || syncing ? 'Syncing...' : `Sync (${activeProfile})`}
            </button>
            {syncMsg && (
              <p
                className={`text-xs font-semibold text-center px-3 flex items-start justify-center gap-1.5 ${
                  syncError ? 'text-rose-500' : 'text-emerald-600'
                }`}
                role="status"
              >
                {syncMsg}
              </p>
            )}

            {/* Deck list */}
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wide mt-5 mb-2 px-1">Your decks</h2>
            {decks.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center">
                <Layers size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="font-semibold text-slate-700">No cards yet</p>
                <p className="text-sm text-slate-500 mt-1">
                  {online
                    ? 'Fetching your Piping & P&ID Master Deck...'
                    : 'Connect online to pull your deck, or tap “Card” to create one.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {decks.map((d) => {
                  const deckCards = filteredCards.filter((c) => c.deck === d.name);
                  if (deckCards.length === 0) return null;
                  return (
                    <DeckCard
                      key={d.name}
                      deck={d}
                      cards={deckCards}
                      mastery={deckMasteryPct(deckCards)}
                      onStudy={() => {
                        // Honor the deck's picked tier scope (right-side + selector) when studying.
                        const scope = getTierScope(activeProfile, d.name);
                        const tiers = computeTiers(deckCards);
                        const max = tiers.reduce((m, t) => (t.unlocked ? t.tier : m), 1);
                        const scoped =
                          scope === null
                            ? deckCards
                            : deckCards.filter((c) =>
                                scope === 'all' ? cardTier(c) <= max : cardTier(c) === scope
                              );
                        setSessionStart({ cards: scoped.length > 0 ? scoped : deckCards, title: d.name });
                      }}
                      onPracticeTiers={(tcards, ttitle) => setSessionStart({ cards: tcards, title: ttitle })}
                      onOpenPath={() => {
                        setPathDeck(d.name);
                        setTab('path');
                      }}
                      profile={activeProfile}
                    />
                  );
                })}
              </div>
            )}

            {/* Mastery summary */}
            {cards.length > 0 && (
              <div className="mt-5 bg-white rounded-2xl border border-slate-200 p-4">
                <h3 className="font-bold text-sm text-slate-700 mb-3">Mastery breakdown</h3>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {(['new', 'learning', 'familiar', 'mastered'] as const).map((lvl) => {
                    const n = cards.filter((c) => masteryLevel(c.strength) === lvl).length;
                    const colors: Record<string, string> = {
                      new: 'bg-slate-100 text-slate-600',
                      learning: 'bg-rose-100 text-rose-600',
                      familiar: 'bg-amber-100 text-amber-600',
                      mastered: 'bg-emerald-100 text-emerald-600',
                    };
                    return (
                      <div key={lvl} className={`rounded-xl py-2.5 ${colors[lvl]}`}>
                        <div className="text-lg font-extrabold">{n}</div>
                        <div className="text-[10px] uppercase tracking-wide font-semibold">{lvl}</div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-400 mt-3 text-center">
                  {mastered} of {cards.length} cards fully mastered
                </p>
              </div>
            )}
          </>
        )}

        {tab === 'path' && (
          <LearningPathScreen
            decks={decks}
            cards={cards}
            profile={activeProfile}
            selectedDeck={pathDeck}
            onDeckChange={setPathDeck}
            onPractice={(pathCards, title) => setSessionStart({ cards: pathCards, title })}
          />
        )}

        {tab === 'packs' && (
          <CustomPacksScreen
            key={activeProfile}
            cards={cards}
            packs={packs}
            profile={activeProfile}
            onSavePack={(p) => {
              void putPack(p, activeProfile).then(() => refresh(activeProfile));
            }}
            onDeletePack={(id) => {
              void deletePack(id, activeProfile).then(() => refresh(activeProfile));
            }}
            onStartSession={(p) => {
              const packCards = p.cardIds.map((id) => cards.find((c) => c.id === id)).filter((c): c is Card => Boolean(c));
              setSessionStart({ cards: packCards, title: p.name });
            }}
            onCardsChanged={() => void refresh(activeProfile)}
          />
        )}

        {tab === 'stats' && (
          <StatsScreen key={activeProfile} cards={cards} profile={activeProfile} onDrill={() => setSessionStart({ cards: pickWeakest(cards, 10), title: 'Drill weakest cards' })} />
        )}
        {tab === 'settings' && (
          <SettingsErrorBoundary key={activeProfile}>
            <SettingsScreen
              key={activeProfile}
            settings={settings}
            cards={cards}
            profile={activeProfile}
            onProfileChange={(p) => void switchProfile(p)}
              onRefresh={() => {
                void refresh(activeProfile);
                void doCloudSync(true, activeProfile);
              }}
            syncMessage={syncMsg}
            syncing={syncing}
              onSync={() => void doSheetSync()}
            cloudSyncing={cloudSyncing}
              onCloudSync={() => void doCloudSync(false)}
            />
          </SettingsErrorBoundary>
        )}
      </main>

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-lg mx-auto grid grid-cols-5">
          {(
            [
              ['home', Layers, 'Decks'],
              ['path', MapIcon, 'Path'],
              ['packs', Package, 'Packs'],
              ['stats', BarChart3, 'Stats'],
              ['settings', SettingsIcon, 'Settings'],
            ] as const
          ).map(([t, Icon, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex flex-col items-center py-2.5 gap-0.5 text-[10px] font-semibold transition-colors ${
                tab === t ? 'text-brand-600' : 'text-slate-400'
              }`}
            >
              <Icon size={22} />
              {label}
            </button>
          ))}
        </div>
      </nav>

      {browsing && (
        <CardBrowser
          cards={browsing}
          profile={activeProfile}
          onCardSaved={() => {
            void refresh(activeProfile);
            void doCloudSync(true, activeProfile);
          }}
          onClose={() => setBrowsing(null)}
        />
      )}

      {editing && (
        <CardEditor
          card={editing === 'new' ? null : editing}
          profile={activeProfile}
          decks={decks.map((d) => d.name)}
          allTags={allTags}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}
