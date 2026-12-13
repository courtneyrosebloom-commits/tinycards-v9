# Project memory

## Product intent & audience

- Flashcard study PWA (Vite + React) with spaced repetition (card mastery, reps, accuracy, due dates), XP, streaks, deck percentages, and daily stats.
- Supports multi-user profiles on one device, notably "CB" and "Guest"; profile selection matters for state loading and syncing.

## Brand personality & voice

- Not yet inferred from this turn.

## Visual design & UX direction

- Not yet strongly inferred; app is utility/study-focused. Deck-level progress percentages and stats surfaced in the UI (deck completion %, XP, streak). Avoid regressing these displays.

## Decisions, constraints & rationale

- Preserve all existing features: offline PWA support, Google Sheets CSV sync, profiles "CB"/"Guest", and `src/lib/userProfileStore.ts`. Never remove features.
- Supabase `public.user_progress` is the cross-device source; rows may store `cards_state` either as `{cards: [card objects with id, mastery, accuracy, reps, due dates]}` or as flat per-card maps — hydration must handle both. Watch for a shadowing bug where a content-only `cards` list can hide the real review map; prefer the review map.
- Startup hydration order: hydrate the selected profile's Supabase row on app startup, profile switch, and manual Sync click BEFORE rendering 0% defaults.
- Cloud hydration merges (not overwrites) with local/IndexedDB state: per-card, the copy with more review history wins; daily stats merge by date.
- Google Sheets CSV sync (startup + manual) updates card content/decks/images but must always merge and preserve mastery/reps/accuracy/due dates by card `id` — never reset progress.
- Service worker (`sw.js` / Vite PWA config) uses skipWaiting + clientsClaim, and a build-time-stamped version string so each deploy busts stale caches; relies on auto-reload after update.
- Keep auth credentials in secure storage; never store tokens/keys in memory or code.
- Note: a pre-existing TypeScript strictness issue existed around optional `profile` vs `pushUserProfile` requiring a profile.

## Open questions & assumptions

- Assumed Supabase is the authoritative cloud store; Sheets CSV is a content source, not a progress source.
- Exact conflict rule ("more review history wins") not yet user-confirmed; may need revisiting for cross-device edits.
- Whether cloud writes back to Supabase should also merge server-side is unresolved.