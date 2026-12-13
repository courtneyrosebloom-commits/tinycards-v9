import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  X,
  Check,
  Droplets,
  Sun,
  Moon,
  CloudSun,
  Wand2,
  BookOpen,
  Users,
  Palette,
  Cloud,
  RefreshCw,
  Clock,
  Link2,
  AlertCircle,
  CheckCircle2,
  Download,
  Upload,
} from 'lucide-react';
import type { Card, DisplayMode, ProfileId, Settings } from '@/lib/types';
import { saveSettings, exportBackup, importBackup } from '@/lib/db';
import { pushUserProfile } from '@/lib/userProfileStore';
import { syncFromCsv, parseCsv } from '@/lib/sync';
import { PROFILES } from '@/lib/profile';
import {
  DEFAULT_THEME_HEX,
  DISPLAY_MODES,
  buildCustomSwatches,
  isValidHex,
  normalizeHex,
  settingsThemeHex,
  type CustomSwatch,
} from '@/lib/theme';

interface Props {
  settings: Settings;
  cards: Card[];
  profile?: ProfileId;
  onProfileChange?: (profile: ProfileId) => void;
  onRefresh: () => void;
  onSync: () => void;
  syncing: boolean;
  syncMessage: string | null;
  cloudSyncing?: boolean;
  onCloudSync?: () => void;
}

/** 4-swatch gradient popup for the Custom display mode. */
function CustomSwatchPopup({
  hex,
  currentTier,
  onPick,
  onClose,
}: {
  hex: string;
  currentTier: 1 | 2 | 3 | 4;
  onPick: (tier: 1 | 2 | 3 | 4) => void;
  onClose: () => void;
}) {
  const swatches = useMemo<CustomSwatch[]>(() => buildCustomSwatches(hex), [hex]);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-white rounded-3xl shadow-2xl p-5 card-enter"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Custom display shade"
      >
        <div className="flex items-center justify-between mb-1">
          <h4 className="font-extrabold text-slate-800 flex items-center gap-2">
            <Droplets size={17} className="text-brand-500" /> Custom shade
          </h4>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-full text-slate-400 active:bg-slate-100">
            <X size={18} />
          </button>
        </div>
        <p className="text-xs text-slate-500 mb-4 leading-relaxed">
          Four shades of your theme color, lightest on the left to darkest on the right. Text contrast adjusts
          automatically — pick the one that feels best.
        </p>
        {/* The light-to-dark gradient strip */}
        <div
          className="h-2.5 rounded-full mb-4"
          style={{
            background: `linear-gradient(to right, ${swatches[0].chip}, ${swatches[1].chip}, ${swatches[2].chip}, ${swatches[3].chip})`,
          }}
        />
        <div className="grid grid-cols-4 gap-2">
          {swatches.map((sw) => (
            <button
              key={sw.tier}
              onClick={() => onPick(sw.tier)}
              aria-label={`${sw.label} shade`}
              className={`rounded-2xl p-2 border-2 flex flex-col items-center gap-1.5 transition-all active:scale-95 ${
                currentTier === sw.tier ? 'border-brand-500 shadow-md' : 'border-slate-200'
              }`}
              style={{ backgroundColor: sw.surface }}
            >
              <span
                className="w-full h-10 rounded-xl flex items-end justify-center pb-1"
                style={{ background: `linear-gradient(to bottom, ${sw.headerFrom}, ${sw.headerTo})` }}
              >
                <span className="w-4/5 h-2 rounded-full" style={{ backgroundColor: sw.page }} />
              </span>
              <span className="text-[11px] font-extrabold" style={{ color: sw.text }}>
                {sw.label}
              </span>
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center"
                style={{ backgroundColor: sw.accent }}
              >
                {currentTier === sw.tier && <Check size={12} strokeWidth={3.5} color={sw.onAccent} />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Guide modal shown from the "How to Use / Guide" button in Settings. */
function GuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="How to use TinyDeck"
      >
        <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-slate-100 px-5 py-4 flex items-center justify-between">
          <h3 className="font-extrabold text-slate-800">How to Use / Guide</h3>
          <button onClick={onClose} aria-label="Close guide" className="p-1.5 rounded-full text-slate-400 active:bg-slate-100">
            <X size={20} />
          </button>
        </div>
        <div className="px-5 py-4 space-y-4 text-sm text-slate-600 leading-relaxed">
          <section>
            <h4 className="font-bold text-slate-800 mb-1">1. Load your deck</h4>
            <p>Paste your published Google Sheets CSV link in “Google Sheets sync” and tap “Sync now”, or import a CSV file. Cards never lose their memory progress when the sheet updates.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">2. Study</h4>
            <p>From Decks, tap “Study” for due cards or pick a deck. Choose Mixed, Multiple Choice, Type-In, or Select-2-of-6. A 5-in-a-row streak triggers sparkles.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">3. Learning Path</h4>
            <p>Open the Path tab to see your roadmap: tiers unlock one after another as you reach 90% accuracy. Branches (like APA and INPEX) merge into a combined comparison node. Each node fills with water as you master it.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">4. Profiles</h4>
            <p>CB and Guest each keep their own progress, XP, streak, theme, and display mode — on this device and in the cloud. Switch profiles from the header or the picker on launch.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">5. Display modes</h4>
            <p>Light, Dark, Medium, or Custom (four shades built from your theme color). Text contrast adjusts automatically; gold/green/orange/red progress colors never change.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">6. Offline &amp; cloud</h4>
            <p>Everything works offline (installable PWA, IndexedDB storage). Whenever you finish an exercise — and at app start or profile switch — progress pushes to Supabase, so any fresh browser or device restores where you left off.</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-800 mb-1">7. Custom packs &amp; stats</h4>
            <p>Packs group any cards into a named set for focused study. Stats shows daily reviews, accuracy, due forecast, and mastery breakdown.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

export class SettingsErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-2xl border border-rose-200 p-5 text-center">
          <h2 className="font-extrabold text-slate-800">Settings are temporarily unavailable</h2>
          <p className="text-sm text-slate-500 mt-1">Your cards and study progress are still safe. Return to another tab and try Settings again.</p>
          <button onClick={() => this.setState({ hasError: false })} className="mt-4 bg-brand-500 text-white font-bold rounded-xl px-4 py-2.5">Try again</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function SettingsScreen({
  settings: inputSettings,
  cards,
  profile,
  onProfileChange,
  onRefresh,
  onSync,
  syncing,
  syncMessage,
  cloudSyncing,
  onCloudSync,
}: Props) {
  const activeProfile: ProfileId = profile ?? inputSettings.profileId ?? 'CB';
  const settings: Settings = {
    ...inputSettings,
    profileId: activeProfile,
    sheetsCsvUrl: inputSettings.sheetsCsvUrl ?? '',
    autoSync: inputSettings.autoSync ?? true,
    streak: Number.isFinite(inputSettings.streak) ? inputSettings.streak : 0,
    xp: Number.isFinite(inputSettings.xp) ? inputSettings.xp : 0,
    themeHex: inputSettings.themeHex ?? '',
    displayMode: inputSettings.displayMode ?? 'light',
    customTier: inputSettings.customTier === 2 || inputSettings.customTier === 3 || inputSettings.customTier === 4 ? inputSettings.customTier : 1,
  };
  const [url, setUrl] = useState(settings.sheetsCsvUrl);
  useEffect(() => {
    setUrl(settings.sheetsCsvUrl);
  }, [settings.sheetsCsvUrl, activeProfile]);
  const [saved, setSaved] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const [themeHex, setThemeHex] = useState(settings.themeHex || '');
  useEffect(() => {
    setThemeHex(settings.themeHex || '');
  }, [settings.themeHex, activeProfile]);

  const [showSwatches, setShowSwatches] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const displayMode: DisplayMode = settings.displayMode ?? 'light';
  const customTier = settings.customTier ?? 1;

  async function saveDisplay(mode: DisplayMode, tier: 1 | 2 | 3 | 4 = customTier) {
    await saveSettings({ ...settings, displayMode: mode, customTier: tier }, activeProfile);
    onRefresh();
    void pushUserProfile(activeProfile, { reason: 'display-settings' });
  }

  async function saveThemeHex(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      await saveSettings({ ...settings, themeHex: '' }, activeProfile);
      onRefresh();
      return;
    }
    if (!isValidHex(trimmed)) {
      setMsg('Theme color must be a hex code like #2F80ED');
      setIsError(true);
      setTimeout(() => setMsg(null), 6000);
      return;
    }
    await saveSettings({ ...settings, themeHex: normalizeHex(trimmed) }, activeProfile);
    setThemeHex(normalizeHex(trimmed));
    onRefresh();
    void pushUserProfile(activeProfile, { reason: 'display-settings' });
  }

  async function saveUrl() {
    await saveSettings({ ...settings, sheetsCsvUrl: url.trim() }, activeProfile);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onRefresh();
  }

  async function importCsvFile(file: File) {
    try {
      const text = await file.text();
      parseCsv(text); // validates it parses
      const res = await syncFromCsv(text, undefined, activeProfile);
      setMsg(`Imported: ${res.added} new, ${res.updated} updated`);
      setIsError(false);
      onRefresh();
    } catch (e) {
      setMsg(`Import failed: ${e instanceof Error ? e.message : 'bad file'}`);
      setIsError(true);
    }
    setTimeout(() => setMsg(null), 6000);
  }

  async function downloadBackup() {
    const json = await exportBackup(activeProfile);
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tinydeck-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importBackupFile(file: File) {
    try {
      const json = await file.text();
      const res = await importBackup(json, activeProfile);
      setMsg(`Restored ${res.cards} cards and ${res.images} images`);
      setIsError(false);
      onRefresh();
    } catch (e) {
      setMsg(`Restore failed: ${e instanceof Error ? e.message : 'bad file'}`);
      setIsError(true);
    }
    setTimeout(() => setMsg(null), 6000);
  }

  const lastSync = settings.lastSyncAt ? new Date(settings.lastSyncAt).toLocaleString() : 'never';
  const lastCloudSync = settings.lastCloudSyncAt ? new Date(settings.lastCloudSyncAt).toLocaleString() : 'never';

  const MODE_ICONS: Record<DisplayMode, typeof Sun> = {
    light: Sun,
    dark: Moon,
    medium: CloudSun,
    custom: Wand2,
  };

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-xl font-extrabold text-slate-800 pt-2">Settings</h2>

      {/* Profile switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2">
          <Users size={16} className="text-brand-500" /> Profile
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Each profile keeps its own progress, XP, streak, daily stats, and synced sheet link on this device and in
          the cloud. Card content from the sheet is shared.
        </p>
        <div className="flex bg-slate-100 rounded-full p-0.5 w-fit" role="tablist" aria-label="Active profile">
          {PROFILES.map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={activeProfile === p}
              onClick={() => onProfileChange?.(p)}
              className={`text-xs font-bold rounded-full px-4 py-2 transition-colors ${
                activeProfile === p ? 'bg-brand-500 text-white shadow-sm' : 'text-slate-600 active:bg-slate-200'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Display mode */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2">
          <Palette size={16} className="text-brand-500" /> Display mode
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Applies to the whole app for “{activeProfile}” and syncs to the cloud. Text contrast adjusts automatically;
          gold, green, orange, and red progress colors never change.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {DISPLAY_MODES.map((m) => {
            const Icon = MODE_ICONS[m.id];
            const selected = displayMode === m.id || (m.id === 'custom' && displayMode === 'custom');
            return (
              <button
                key={m.id}
                onClick={() => {
                  if (m.id === 'custom') {
                    setShowSwatches(true);
                    if (displayMode !== 'custom') void saveDisplay('custom');
                  } else {
                    void saveDisplay(m.id);
                  }
                }}
                aria-pressed={selected}
                className={`flex items-start gap-2 rounded-2xl border-2 p-3 text-left transition-all active:scale-[0.98] ${
                  displayMode === m.id ? 'border-brand-500 bg-brand-50 shadow-sm' : 'border-slate-200 bg-white'
                }`}
              >
                <Icon size={18} className={displayMode === m.id ? 'text-brand-600 mt-0.5' : 'text-slate-400 mt-0.5'} />
                <span className="min-w-0">
                  <span className={`block text-sm font-bold ${displayMode === m.id ? 'text-brand-700' : 'text-slate-700'}`}>
                    {m.label}
                  </span>
                  <span className="block text-[10px] text-slate-400 leading-snug">{m.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {displayMode === 'custom' && (
          <button
            onClick={() => setShowSwatches(true)}
            className="w-full text-xs font-bold text-brand-600 underline underline-offset-2 py-1"
          >
            Open shade picker (currently shade {customTier})
          </button>
        )}
      </div>

      {/* How to use / Guide */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <button
          onClick={() => setShowGuide(true)}
          className="w-full flex items-center justify-center gap-2 bg-brand-50 active:bg-brand-100 text-brand-700 font-bold rounded-xl py-3 text-sm transition-colors"
        >
          <BookOpen size={16} /> How to Use / Guide
        </button>
      </div>

      {/* Supabase cloud sync */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2">
          <Cloud size={16} className="text-brand-500" /> Cloud sync (Supabase)
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Progress for “{activeProfile}” syncs with Supabase and merges non-destructively — your progress is never
          wiped. Progress also auto-saves to the cloud after every exercise. Offline or without a connection,
          everything keeps working from local storage.
        </p>
        <button
          onClick={onCloudSync}
          disabled={cloudSyncing || !onCloudSync}
          className="w-full bg-slate-100 disabled:opacity-50 active:bg-slate-200 text-slate-700 font-bold rounded-xl py-2.5 text-sm flex items-center justify-center gap-1.5"
        >
          <RefreshCw size={15} className={cloudSyncing ? 'animate-spin' : ''} />
          {cloudSyncing ? 'Cloud syncing...' : 'Sync now (cloud)'}
        </button>
        <p className="text-xs text-slate-400 flex items-center gap-1.5">
          <Clock size={12} /> Last cloud sync: {lastCloudSync}
        </p>
      </div>

      {/* Google Sheets sync */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2">
          <Link2 size={16} className="text-brand-500" /> Google Sheets sync
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          In Google Sheets: File → Share → Publish to web → choose “CSV”. Paste that link here. Syncing never deletes
          your cards — it only adds new ones and updates text and images, keeping each card&apos;s memory strength.
        </p>
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://docs.google.com/spreadsheets/.../pub?output=csv"
          className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-400"
        />
        <div className="flex gap-2">
          <button
            onClick={saveUrl}
            className="flex-1 bg-slate-100 active:bg-slate-200 text-slate-700 font-bold rounded-xl py-2.5 text-sm"
          >
            {saved ? 'Saved' : 'Save link'}
          </button>
          <button
            onClick={onSync}
            disabled={syncing}
            className="flex-1 bg-brand-500 disabled:opacity-50 active:bg-brand-600 text-white font-bold rounded-xl py-2.5 text-sm flex items-center justify-center gap-1.5"
          >
            <RefreshCw size={15} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Syncing...' : 'Sync now'}
          </button>
        </div>
        <label className="flex items-center justify-between text-sm text-slate-600">
          Auto-sync when online
          <input
            type="checkbox"
            checked={settings.autoSync}
            onChange={async (e) => {
              await saveSettings({ ...settings, autoSync: e.target.checked }, activeProfile);
              onRefresh();
            }}
            className="w-5 h-5 accent-brand-500"
          />
        </label>
        <p className="text-xs text-slate-400 flex items-center gap-1.5">
          <Clock size={12} /> Last sync: {lastSync}
        </p>
        {(syncMessage || msg) && (
          <p className={`text-xs font-semibold flex items-start gap-1.5 ${isError ? 'text-rose-500' : 'text-emerald-600'}`}>
            {isError ? <AlertCircle size={14} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={14} className="shrink-0 mt-0.5" />}
            {syncMessage || msg}
          </p>
        )}
      </div>

      {/* CSV file import */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h3 className="font-bold text-sm text-slate-700">Import CSV file</h3>
        <p className="text-xs text-slate-500">Offline alternative: import a .csv file directly.</p>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importCsvFile(f);
          }}
          className="text-sm text-slate-600 file:mr-3 file:rounded-xl file:border-0 file:bg-brand-50 file:text-brand-600 file:font-bold file:px-4 file:py-2"
        />
      </div>

      {/* Sound & effects */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
        <h3 className="font-bold text-sm text-slate-700">Sounds & effects</h3>
        <p className="text-xs text-slate-500">Synthesized answer sounds and 5-in-a-row sparkles. Saved per profile.</p>
        <label className="flex items-center justify-between text-sm text-slate-600">
          Sound effects on
          <input
            type="checkbox"
            checked={settings.soundEnabled !== false}
            onChange={async (e) => {
              await saveSettings({ ...settings, soundEnabled: e.target.checked }, activeProfile);
              onRefresh();
            }}
            className="w-5 h-5 accent-brand-500"
          />
        </label>
      </div>

      {/* Theme color */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2">
          <Palette size={16} className="text-brand-500" /> Theme color (hex)
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          Pick an accent color for “{activeProfile}” — buttons, tabs, headers, and page tint all follow it. Saved per
          profile and synced to the cloud. Gold, green, orange, and red progress colors always stay the same.
        </p>
        <div className="flex items-center gap-3">
          <label
            className="relative w-11 h-11 rounded-xl border border-slate-200 shadow-sm shrink-0 cursor-pointer overflow-hidden"
            style={{ backgroundColor: themeHex && isValidHex(themeHex) ? themeHex : DEFAULT_THEME_HEX }}
            aria-label="Pick theme color"
          >
            <input
              type="color"
              value={themeHex && isValidHex(themeHex) ? normalizeHex(themeHex) : DEFAULT_THEME_HEX}
              onChange={(e) => {
                setThemeHex(e.target.value.toUpperCase());
                void saveThemeHex(e.target.value);
              }}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </label>
          <input
            value={themeHex}
            onChange={(e) => setThemeHex(e.target.value)}
            onBlur={() => void saveThemeHex(themeHex)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void saveThemeHex(themeHex);
            }}
            placeholder={DEFAULT_THEME_HEX}
            className="flex-1 border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-brand-400 uppercase"
          />
        </div>
        <div className="flex gap-2">
          {['#7C3AED', '#FF4FA3', '#0EA5E9', '#10B981', '#F97316', '#EF4444'].map((preset) => (
            <button
              key={preset}
              onClick={() => {
                setThemeHex(preset);
                void saveThemeHex(preset);
              }}
              aria-label={`Theme ${preset}`}
              className="w-7 h-7 rounded-full border border-white shadow-sm ring-1 ring-slate-200 active:scale-110 transition-transform"
              style={{ backgroundColor: preset }}
            />
          ))}
          <button
            onClick={() => {
              setThemeHex('');
              void saveThemeHex('');
            }}
            className="ml-auto text-xs font-bold text-slate-500 underline underline-offset-2"
          >
            Reset to Default
          </button>
        </div>
      </div>

      {/* Backup */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-slate-700">Backup</h3>
        <button
          onClick={downloadBackup}
          className="w-full bg-slate-100 active:bg-slate-200 text-slate-700 font-bold rounded-xl py-2.5 text-sm flex items-center justify-center gap-2"
        >
          <Download size={15} /> Export JSON backup
        </button>
        <button
          onClick={() => importRef.current?.click()}
          className="w-full bg-slate-100 active:bg-slate-200 text-slate-700 font-bold rounded-xl py-2.5 text-sm flex items-center justify-center gap-2"
        >
          <Upload size={15} /> Import JSON backup
        </button>
        <input
          ref={importRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importBackupFile(f);
          }}
        />
        <p className="text-xs text-slate-400">{cards.length} cards stored on this device</p>
      </div>

      {/* Sheet format */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <h3 className="font-bold text-sm text-slate-700 mb-2">Sheet format</h3>
        <code className="block text-[11px] bg-slate-50 rounded-lg p-3 text-slate-600 leading-relaxed overflow-x-auto">
          id,deck,tags,front_text,front_image,back_text,back_image,hint,difficulty
        </code>
        <p className="text-xs text-slate-500 mt-2">
          Image columns accept a URL, a raw &lt;svg&gt;...&lt;/svg&gt; string, or can be left empty. Multiple tags are
          separated by semicolons. <span className="font-semibold">difficulty</span> (1, 2, 3…) sets the card&apos;s
          tier on the Learning Path.
        </p>
      </div>

      {showSwatches && (
        <CustomSwatchPopup
          hex={themeHex && isValidHex(themeHex) ? normalizeHex(themeHex) : settingsThemeHex(settings) || DEFAULT_THEME_HEX}
          currentTier={customTier}
          onPick={(tier) => {
            void saveDisplay('custom', tier);
            setShowSwatches(false);
          }}
          onClose={() => setShowSwatches(false)}
        />
      )}
      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}
    </div>
  );
}
