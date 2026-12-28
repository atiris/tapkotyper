# 124 Letters already on their way after a slip cost nothing

What and why: when a slip takes or restarts a word, a fluent child's next letters are already coming. The copy row (`src/game/modes/kit/copy-row.ts:86`), the spell ribbon (`egg-spell.ts:186`) and the beeping pile (`junkyard-wake.ts:246`) set the next target at once, so each late letter is a new slip: a slip and two late letters cost 3 words and add 6. The thicket and the lullaby do not do it. Spec changed: `.specify/game/mechanics.md`.

Decisions
- One rule in the runtime, not in the modes: when a slip takes, replaces or restarts the locked word, the runtime remembers the rest of the old word after the expected letter. For 500 ms a wrong key that equals the next remaining letter is dropped (no mistake, no statistics, no sound, no streak) and the remainder moves on; also the letter that was expected at the slip.
- The grace ends with the first key that fits the new target, the first key that fits neither, or the time. A key that fits the new target is always taken as right.
- The slip itself counts as today. Exact levels stay exact. The same rule covers a half-typed word that left the scene (`kit/approach.ts` release).

### Step 1 - The grace
- [x] A small pure class beside `src/game/typing.ts` with unit tests, wired where the runtime calls `wrongKey`
- [x] A test driving the real modes (copy row, both ribbons, wind) with a slip and two late letters at 250 ms: one word lost, one penalty

Progress (2026-12-28)
- `src/game/late-keys.ts` (`LateKeys`), asked in `onChar` before the space rule (a late space of the old word must move the remainder on) and before the mode's verdict; `TypingCore.fits` tells whether the new target takes a key.
- "Taken or restarted" is read from the word after `mode.onWrong`: gone, unselectable (a rushing gust) or fewer letters typed. No mode declares it. A half-typed word that leaves is caught around `mode.update`, so a path sign closed by its clock is covered too.
- "The letter expected at the slip" may also be the one left out: the first late key may be the expected letter or the one after it.
- A late letter equal to the first letter of the new word counts as right (the plan's rule), so the tests use words without repeated letters.
- The mode tests (`late-keys.test.ts`) drive the mode classes with the runtime's key flow copied into the test, as `rhythm.test.ts` does.

## Finish
`npm run test:affected`.

## Done - 2026-12-28
Shipped: `LateKeys` wired into the runtime, with unit and real-mode tests; `npm run test:affected` green (32 e2e) and a check on the wind level in the browser. Nothing left out.
