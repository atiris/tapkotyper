# 114 Imported and stored players are checked field by field

What and why: `normalizeProfile` (`src/storage/store.ts:81`) fills missing fields but keeps wrong-typed ones, so a damaged import or stored player makes the start page draw nothing for every player of the device (3 of 9 damaged samples), or blanks that player's map (2 of 9). Unreadable stored JSON starts empty and the first save overwrites it. Spec: `.specify/profiles/profiles.md` ("Import validates the file", "broken parts are dropped"). No migration, no data version.

### Step 1 - Validate, isolate, keep a copy
- [ ] `normalizeProfile` checks the type of every field against its default from `newProfile` (nested: companion, settings, progress, stats.keys entries, stats.sessions entries, tasks, customMessages, surprises): a wrong type, NaN or an unknown enum value (kind, accessory, layout, language) takes the default; an array drops only its bad entries; a record drops only its bad values. One generic helper driven by the defaults, not a check per field; special cases only where the default says nothing (nullable numbers, records).
- [ ] The same function serves stored data, the session guest, `.json` import, `.tapko` and move links (check every caller of `isProfile` and `normalizeProfile`). Good older players keep everything: a test round-trips `newProfile` and a rich profile unchanged.
- [ ] A start-page card that throws while drawing is replaced by a plain card with the name and the way to its settings; the other cards draw.
- [ ] Stored text that does not parse is copied once to `<STORE_KEY>.broken` before the first save; nothing in the UI.
- [ ] Unit tests with a table of damaged samples (string for object, null, array for record, number for string, bad companion kind, bad session entry); one e2e spec case: import of a damaged player leaves the start page with both cards.

## Finish
`npm run test:affected`; in the browser import a damaged player on the dev server, the start page and the map still draw, console clean.
