# 116 Two open tabs keep each other's progress

What and why: every tab reads all players once at start and each save writes its whole copy back (`src/storage/store.ts:189-202`), so the older tab erases what the newer one did. Reproduced: a task link opened in a second tab, one F4 in the first, and the task, the session and the stars are gone; a new player made in the second tab vanished too. Typical cause: a teacher's link opened while the game is open, or the installed app beside a tab. Spec: `.specify/profiles/profiles.md`.

Decisions
- A save re-reads storage first and writes only what this tab changed since it last read: per player, and per top-level field of `StoreData`. A player removed in another tab stays removed unless this tab changed them afterwards. A new player from either tab stays.
- The same player changed in both: levels take the better result per level, sets and lists of won things and tasks are joined, counters and the rest take this tab's value when only it changed, else the newer save. One pure function `mergeStore(base, mine, theirs)` with tests, no locks, no messages between tabs.
- A tab listens to `storage` and takes over the other tab's data at once, also when it becomes visible; `app.profile` must then point to the fresh object. The screen on show redraws only on the start page and the map; a level in play goes on and its result lands on the fresh data.
- The guest lives in `sessionStorage`, one per tab: unchanged. No new fields in the UI, no data version.

### Step 1 - Merge on save [opus]
- [x] `mergeStore` + `Store.save` with the base kept since the last read; unit tests for each decision above (two `Store` objects over one fake storage)
- [x] Find the places that hold a profile object over time (`const p = app.profile` in screens, runtime, modes) and make them safe with a replaced object, or keep the object and refill it in place, whichever is smaller; say which in Progress

### Step 2 - Take over from the other tab
- [x] `storage` and `visibilitychange` listeners, redraw of the start page and the map
- [x] e2e spec with two pages of one context: task link taken in B, F4 in A, the task stays; player made in B stays after a save in A; a level finished in B shows on A's map. Line in `RULES` of `scripts/test-affected.mjs`

## Progress
- Step 1: `src/storage/merge.ts` (`mergeStore`, `refill`), `Store.takeOver()` reads the other tab's save and returns true when there was one; `save()` calls it. Step 2 only has to call `takeOver()` from the listeners and redraw.
- The objects are kept and refilled in place (about 60 places hold `app.profile`, its settings, progress or a task), so `app.profile` needs no new pointer. Only a player removed in the other tab leaves the store while `app.profile` still holds them: step 2 sends the map to the start page then. A change made to them afterwards brings them back (`Store.update`).
- A player removed here is removed also when the other tab changed them; "delete all" takes over first, so it deletes the players the other tab made too.
- Worn accessories, key statistics of one key and a day's session are taken whole from one tab, never mixed. A task's best run is the better one. A thing one tab lost (a parrot flown away) stays lost.
- Checked: unit suite, `play`, `teacher-links`, `parent`, `theme`. The store is in `GLOBAL`, so `test:affected` runs the whole e2e suite: run it in parts with `npx playwright test <specs> --fully-parallel --workers=4` side by side over one running server (one worker per file takes over 10 minutes for `play` alone). Under that load the super word (4 s limit) in `play.spec.ts` "the fairy story" failed once and passed 3 of 3 alone.
- An emptied storage counts as nothing new: this tab writes its data back, as before.
- Step 2: `src/app/other-tabs.ts` redraws the start page (task link page included) and the map by opening their address again, which also sends a removed player to the start page. A redraw waits until no dialog is open. The map takes the player's language, words and look without `selectProfile`, which saves.
- `takeOver()` is true only when this tab's data changed: tabs order object keys differently, and a redrawn map saves, so comparing texts alone would make two maps write in turns.
- A theme chosen in the other tab shows from the next player pick or reload, not at once.
- Checked: unit suite (814), whole e2e suite (111, 4 workers, green), two tabs by hand in the browser, console clean.

## Done - 2026-12-28
Shipped: a save keeps what another tab saved, and the other tab takes it over at once. Left out: nothing.

## Finish
`npm run test:affected`; the two-tab story by hand in the browser, console clean.
