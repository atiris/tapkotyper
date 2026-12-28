# 115 The US lessons no longer wait for the semicolon

What and why: `;` is in the 4th US lesson group (`src/learning/lessons.ts:26`), but no target ever holds it (`letterKeys` drops it, it is not in `MARK_RATE`, `src/words/words.ts:163-172`), so `advanceLesson` never opens `g h` and the English game ends in world 2. Decided: `;` leaves the lesson path (children do not need it in words). Spec already changed: `.specify/learning/lesson-progression.md`.

### Step 1 - Take `;` out and guard every layout
- [ ] `US_GROUPS`: `['a', ';']` becomes `['a']`. The world key lists (`src/game/levels.ts:18-30`) name places; `l1` is then a key US never teaches, which the lists already allow: check that a US child is not asked for it (map tooltip, closed world panel, `keyMastery` paths) and correct the comment if needed.
- [ ] Enter marks: `enterAfter` for US waits for `'` instead of `;`.
- [ ] Need counts of the worlds (`needCount`, `ramp`) still hold for US with one key less; adjust the tests, not the other layouts' counts.
- [ ] A stored US player who has `;` unlocked goes on: an unlocked key outside the lesson order holds nothing back (`newestUnlocked`, `notReadyKeys`, `aimKeys`). No migration.
- [ ] Unit test over all layouts: for every lesson key, with the keys up to it known and it in focus, `WordSource` gives it within 200 targets (Shift keys by a capital, space by a phrase). This is the guard against the next such key.
- [ ] Simulated walk in a test: a perfect US typist opens all keys.

## Finish
`npm run test:affected`; in the browser a US player with 9 keys mastered gets `g h` after a level.
