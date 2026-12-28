# 115 The US lessons no longer wait for the semicolon

What and why: `;` is in the 4th US lesson group (`src/learning/lessons.ts:26`), but no target ever holds it (`letterKeys` drops it, it is not in `MARK_RATE`, `src/words/words.ts:163-172`), so `advanceLesson` never opens `g h` and the English game ends in world 2. Decided: `;` leaves the lesson path (children do not need it in words). Spec already changed: `.specify/learning/lesson-progression.md`.

### Step 1 - Take `;` out and guard every layout
- [x] `US_GROUPS`: `['a', ';']` becomes `['a']`. The world key lists (`src/game/levels.ts:18-30`) name places; `l1` is then a key US never teaches, which the lists already allow: check that a US child is not asked for it (map tooltip, closed world panel, `keyMastery` paths) and correct the comment if needed.
- [x] Enter marks: `enterAfter` for US waits for `'` instead of `;`.
- [x] Need counts of the worlds (`needCount`, `ramp`) still hold for US with one key less; adjust the tests, not the other layouts' counts.
- [x] A stored US player who has `;` unlocked goes on: an unlocked key outside the lesson order holds nothing back (`newestUnlocked`, `notReadyKeys`, `aimKeys`). No migration.
- [x] Unit test over all layouts: for every lesson key, with the keys up to it known and it in focus, `WordSource` gives it within 200 targets (Shift keys by a capital, space by a phrase). This is the guard against the next such key.
- [x] Simulated walk in a test: a perfect US typist opens all keys.

Progress
- `l1` was not "never taught" on US: `:` is typed on it, so world 3 would have asked for `:`. `worldKeys` now asks only what the practice order reaches by the need count. SK and CZ lists unchanged.
- "Enter after" (now `enterAfter` in `lessons.ts`: the first right-little-finger home key the lessons teach) split from the home position of the finger (`homePinkyKey`, still `;` on US in tips, cards, about page).
- `newestUnlocked` skips keys outside the order, else a stored `;` pushed last would skip the readiness check.
- With one key less, US reaches `p0` (world 9) and `00` (world 14) a world before the table asks: named exception in `levels.test.ts`, no list changed.
- The guard found the Czech lessons stopping at `w` (only word: `kiwi`; names with W made it count as held). Fixed: names no longer count as holding a letter, and the word sample always has one word with the focus letter (plan 118 step 1 widens this to half the sample).

## Finish
`npm run test:affected`; in the browser a US player with 9 keys mastered gets `g h` after a level.

## Done - 2026-12-28
Shipped: the US lessons no longer teach `;`, a guard test and a simulated walk over every layout, and fixes for what they found (US `:` asked for in world 3, Czech lessons stopping at `w`). Left out: nothing; the fuller sampling of rare letters stays in plan 118.
