# 116 Two open tabs keep each other's progress

What and why: every tab reads all players once at start and each save writes its whole copy back (`src/storage/store.ts:189-202`), so the older tab erases what the newer one did. Reproduced: a task link opened in a second tab, one F4 in the first, and the task, the session and the stars are gone; a new player made in the second tab vanished too. Typical cause: a teacher's link opened while the game is open, or the installed app beside a tab. Spec: `.specify/profiles/profiles.md`.

Decisions
- A save re-reads storage first and writes only what this tab changed since it last read: per player, and per top-level field of `StoreData`. A player removed in another tab stays removed unless this tab changed them afterwards. A new player from either tab stays.
- The same player changed in both: levels take the better result per level, sets and lists of won things and tasks are joined, counters and the rest take this tab's value when only it changed, else the newer save. One pure function `mergeStore(base, mine, theirs)` with tests, no locks, no messages between tabs.
- A tab listens to `storage` and takes over the other tab's data at once, also when it becomes visible; `app.profile` must then point to the fresh object. The screen on show redraws only on the start page and the map; a level in play goes on and its result lands on the fresh data.
- The guest lives in `sessionStorage`, one per tab: unchanged. No new fields in the UI, no data version.

### Step 1 - Merge on save [opus]
- [ ] `mergeStore` + `Store.save` with the base kept since the last read; unit tests for each decision above (two `Store` objects over one fake storage)
- [ ] Find the places that hold a profile object over time (`const p = app.profile` in screens, runtime, modes) and make them safe with a replaced object, or keep the object and refill it in place, whichever is smaller; say which in Progress

### Step 2 - Take over from the other tab
- [ ] `storage` and `visibilitychange` listeners, redraw of the start page and the map
- [ ] e2e spec with two pages of one context: task link taken in B, F4 in A, the task stays; player made in B stays after a save in A; a level finished in B shows on A's map. Line in `RULES` of `scripts/test-affected.mjs`

## Finish
`npm run test:affected`; the two-tab story by hand in the browser, console clean.
