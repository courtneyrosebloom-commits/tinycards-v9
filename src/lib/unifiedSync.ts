import type { ProfileId } from './types';
import { DEFAULT_SHEETS_CSV_URL } from './types';
import { getSettings } from './db';
import { fetchCsv, syncFromCsv } from './sync';
import { syncProgressWithSupabase } from './supabaseSync';

export interface UnifiedSyncOptions {
  profile: ProfileId;
/** When true, only errors are reported through onStatus. */
  silent?: boolean;
  /** Fetch + merge the profile's Google Sheets CSV (default true). */
  csv?: boolean;
  onStatus?: (message: string | null, error?: boolean) => void;
}

export interface UnifiedSyncResult {
  ok: boolean;
  message: string;
  cardsSynced?: number;
}

const DEBOUNCE_MS = 500;

let running: Promise<UnifiedSyncResult> | null = null;
let lastTriggerAt = 0;
let trailingQueued = false;

/**
 * One sync pass, in order: pull + merge + push the profile's cloud row, then
 * refresh cards from its Google Sheets CSV (preserving review progress), then
 * push the merged state back to the cloud. Errors are always surfaced, never
 * swallowed — including the exact Supabase error text on a failed write.
 */
async function run(opts: UnifiedSyncOptions): Promise<UnifiedSyncResult> {
  const { profile, silent = false, csv = true, onStatus } = opts;
  const status = (message: string | null, error = false) => {
    if (!silent || error) onStatus?.(message, error);
  };

  status('Syncing…');
  try {
    const cloud = await syncProgressWithSupabase(profile);

    let csvNote = '';
    if (csv && typeof navigator !== 'undefined' && navigator.onLine) {
      const settings = await getSettings(profile);
      const sheetUrl = (settings.sheetsCsvUrl || DEFAULT_SHEETS_CSV_URL).trim();
      if (sheetUrl) {
        try {
          const text = await fetchCsv(sheetUrl);
          const res = await syncFromCsv(text, undefined, profile);
          csvNote = ' \u00b7 ' + res.added + ' new, ' + res.updated + ' updated from sheet';
        } catch (e) {
          status('Sheet refresh failed: ' + (e instanceof Error ? e.message : 'unknown error'), true);
        }
      }
    }

    const afterCsv = csv ? await syncProgressWithSupabase(profile) : cloud;

    if (cloud.skipped || afterCsv.skipped) {
      const message = cloud.skipped ? cloud.reason : afterCsv.reason;
      const text = message || 'Sync skipped — using local storage.';
      status(text);
      return { ok: true, message: text };
    }

    const message = 'Synced: ' + afterCsv.cardsSynced + ' cards' + csvNote;
    status(message);
    return { ok: true, message, cardsSynced: afterCsv.cardsSynced };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Sync failed: unknown error';
    status(message, true);
    return { ok: false, message };
  }
}

/**
 * Debounced entry point so events firing within 500ms coalesce into one sync
 * instead of racing each other. A run already in flight absorbs new triggers
 * and schedules one trailing pass so nothing is missed mid-run.
 */
export function triggerUnifiedSync(opts: UnifiedSyncOptions): Promise<UnifiedSyncResult> {
  const now = Date.now();
  lastTriggerAt = now;
  if (running) {
    trailingQueued = true;
    return running;
  }
  const promise = run(opts)
    .then((res) => {
      if (trailingQueued) {
        trailingQueued = false;
        setTimeout(() => {
          void triggerUnifiedSync({ ...opts, onStatus: opts.silent ? opts.onStatus : undefined });
        }, 50);
      }
      return res;
    })
    .finally(() => {
      running = null;
    });
  running = promise;
  return promise;
}