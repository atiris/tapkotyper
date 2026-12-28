# 114 Imported and stored players are checked field by field

What and why: `normalizeProfile` (`src/storage/store.ts:81`) fills missing fields but keeps wrong-typed ones, so a damaged import or stored player makes the start page draw nothing for every player of the device (3 of 9 damaged samples), or blanks that player's map (2 of 9). Unreadable stored JSON starts empty and the first save overwrites it. Spec: `.specify/profiles/profiles.md` ("Import validates the file", "broken parts are dropped"). No migration, no data version.

### Step 1 - Validate, isolate, keep a copy
- [x] `normalizeProfile` checks the type of every field against its default from `newProfile` (nested: companion, settings, progress, stats.keys entries, stats.sessions entries, tasks, customMessages, surprises): a wrong type, NaN or an unknown enum value (kind, accessory, layout, language) takes the default; an array drops only its bad entries; a record drops only its bad values. One generic helper driven by the defaults, not a check per field; special cases only where the default says nothing (nullable numbers, records).
- [x] The same function serves stored data, the session guest, `.json` import, `.tapko` and move links (check every caller of `isProfile` and `normalizeProfile`). Good older players keep everything: a test round-trips `newProfile` and a rich profile unchanged.
- [x] A start-page card that throws while drawing is replaced by a plain card with the name and the way to its settings; the other cards draw.
- [x] Stored text that does not parse is copied once to `<STORE_KEY>.broken` before the first save; nothing in the UI.
- [x] Unit tests with a table of damaged samples (string for object, null, array for record, number for string, bad companion kind, bad session entry); one e2e spec case: import of a damaged player leaves the start page with both cards.

## Finish
`npm run test:affected`; in the browser import a damaged player on the dev server, the start page and the map still draw, console clean.

## Done - 2026-12-28
Shipped: `src/storage/check.ts` (generic checker driven by the defaults), the player checks in `store.ts`, the plain card on the start page, the `.broken` copy, unit and e2e tests. `test:affected` green (110 e2e specs), damaged import checked in the browser.

Decisions:
- A field whose default is an array, record or null must declare its check, else the checker throws; the unit tests run it on every new field, so none is silently reset.
- A player is kept when id and name are strings and `progress` and `settings` exist, whatever their type (before: a string for `settings` dropped the whole player).
- Accessory ids and random slots are checked as strings only: the accessory list comes from the picture manifest, not loaded when the store reads, and unknown ids are not drawn.
- List entries that need identity are dropped without it: task (id, title), surprise (id, q, a, trigger), session and key day (date), rhythm note (world, n).
- An unknown stored interface language is reset to none.
- "Delete all players" removes the `.broken` copy too (it holds their data).
- Number keys on the start page click the card, so a plain card opens the settings by its number as well.
- `.tapko` files carry results, not players (checked by `cleanResult`); teacher tasks were left as they were.
