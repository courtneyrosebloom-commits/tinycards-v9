# Project memory

## Product intent & audience

- Study/flashcard app with two user profiles ("CB" and "Guest"), per-card spaced-repetition mastery, deck progression with tier unlocks, daily review stats, XP/streaks.
- Must work fully offline as a PWA; syncs via Google Sheets CSV and Supabase.
- Standing constraint: never remove existing features (study modes, tier roadmap, custom packs, stats, CSV sync, offline PWA, both profiles).

## Brand personality & voice

- Supportive, progress-oriented learning tool; stats and streaks framed positively. No other strong brand signals yet.

## Visual design & UX direction

- User-configurable appearance: theme color (`themeHex`), display mode `'light' | 'dark' | 'medium' | 'custom'`, and a custom shade picker (`customShadeIndex`).
- Theme engine exists in the codebase; shade picker and display-mode changes route through a shared save path.
- UX pattern: hydrate selected profile's data before rendering home to avoid zeroed-stat flashes; home screen acts as rehydration/sync checkpoint.

## Decisions, constraints & rationale

- Supabase project migrated to a new instance (`jmdpdmpzybanzlinkbye.supabase.co`); credentials live in `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Never hardcode or echo the anon key; it is already stored only in `.env` and the client file.
- Supabase client reads env vars first; old hardcoded fallback URL/key was removed and replaced with the new project.
- `src/lib/userProfileStore.ts` is the single source of truth per user: `cards_state` (mastery, accuracy, reps, intervals, due dates), `deck_progress` (completion %, accuracy, tier unlocks), `learning_curves` & `stats` (daily history, accuracy trend, XP, streak, last study date), `display_settings`.
- Supabase `public.user_progress` is the primary live source; IndexedDB is offline-fallback only (used when offline/unreachable, then uploaded on reconnect).
- Table columns are fixed: `user_id`, `sheets_csv_url`, `cards_state`, `stats`, `xp`, `streak`, `last_study_date`, `updated_at`. `deck_progress`, `learning_curves`, and `display_settings` are nested inside `stats` (no schema changes; table already exists with RLS on).
- Hydration triggers: app load, profile selection (CB/Guest), returning to home.
- Push triggers: each card answer, deck/session completion, return to home, display-settings change. Rapid answers are debounced/coalesced into one upload for performance.
- Cloud-first hydration already existed in the sync layer; the new store replaces the older per-feature sync path (`supabaseSync.ts` had the old URL baked in).
- Build verified passing after integration.

## Open questions & assumptions

- Assumed row-level security policies permit anon-key upserts per `user_id` (unverified against live data).
- Conflict resolution on concurrent edits from two devices is last-write-wins via `updated_at` — not explicitly confirmed as desired.
- Whether the Google Sheets CSV sync and Supabase sync should be reconciled if they diverge is unresolved.
- "CB" and "Guest" profile identity mapping to `user_id` values is presumed stable from prior implementation.