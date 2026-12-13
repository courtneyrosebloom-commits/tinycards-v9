/*
# Add display mode settings to user_progress

1. Modified Tables
- `user_progress`
  - `display_mode` (text, nullable): the profile's display mode. One of
    'light', 'dark', 'medium', or 'custom'. Null means "use the app default"
    (light).
  - `custom_tier` (smallint, nullable): when `display_mode` is 'custom', which
    of the 4 lightness swatches (1 = lightest ... 4 = darkest) the user picked
    from the custom popup. Null otherwise.

2. Security
- No changes: RLS stays enabled with the existing per-verb policies for anon +
  authenticated, and the existing table-level grants already cover new
  columns. The values are validated in the app before being stored.

3. Important Notes
- Purely additive: no existing column or row data is touched.
- Synced alongside theme_hex so a fresh browser or device hydrates the same
  look per profile ('CB' / 'Guest').
*/

ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS display_mode text;
ALTER TABLE user_progress ADD COLUMN IF NOT EXISTS custom_tier smallint;
