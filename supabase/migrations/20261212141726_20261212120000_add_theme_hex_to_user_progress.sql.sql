/*
# Add theme_hex to user_progress (per-profile theme color)

1. Modified Tables
- `user_progress`
  - `theme_hex` (text, nullable): the profile's chosen theme color as a hex
    string (e.g. '#4F46E5'). Null means "use the app default". Synced so a
    fresh browser hydrates the same look per profile ('CB' / 'Guest').

2. Security
- No changes: RLS stays enabled with the existing anon + authenticated
  policies; the new nullable column is covered by the existing table-level
  SELECT/INSERT/UPDATE grants.

3. Important Notes
- Purely additive: no existing column or row data is touched.
- Validation of the hex value happens in the app before it is stored.
*/

ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS theme_hex text;
