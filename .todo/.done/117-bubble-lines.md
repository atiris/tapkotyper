# 117 The bubble shows the lines that matter

What and why: `StageTapko.say` drops a new line while one is up (`src/game/runtime/tapko.ts:36`), and `celebrate()` hides the bubble at the end (`src/game/runtime.ts:1303`). Measured in scripted play: the finger hint after three mistakes was shown 0 times of 9, and of 42 closing story lines 1 was shown in full. Spec changed: `.specify/experience/session-pacing.md` (reading rule), `.specify/learning/feedback.md`.

Decisions
- Lines have two ranks: `story` (closing lines, the finger hint, rules, layout and Caps Lock hints) and `talk` (cheers, encouragements). A story line replaces talk at once; talk never replaces anything; a story line waits for a story line still being read, only the newest waits.
- Two mistakes on one key: encouragement as today; the third replaces it with the hint. `wrongStreak.n === 3` stays the only trigger.
- The results wait until the closing line is read (`sayTime`), as they already do for shouts (`resultsAfter`, `callouts.shoutLeft`); the scene idles meanwhile. Enter or a click still skips the wait if it does today.
- A closing line longer than 45 characters is shortened in Slovak and in every other language, so a level's end grows by 4 s at most. Meaning and tone stay, tykanie, no semicolons.

### Step 1 - Ranks, wait, shorter lines
- [x] `say(text, seconds, rank)`; go through all callers (`grep "\.say("` in `src/game`) and mark the story ones; `celebrate` no longer hides a story line
- [x] `resultsAfter` counts the closing line in; the modes' own `END_TIME` stay
- [x] Shorten the long closing lines (`npm run i18n -- story.` lists them) in all languages
- [x] Unit tests of the ranks; an e2e case: three wrong keys show the finger hint; a level's closing line is up until its reading time ends

## Finish
`npm run test:affected`; play two levels in the browser with `?fast` off and see the closing line whole before the card.

## Done - 2026-12-28

Shipped: line ranks in `src/game/narrator.ts`, the results wait for the closing line, long closing lines shortened in en, sk and cs, `e2e/narrator.spec.ts`. Two levels played without `?fast`: the closing line stayed its reading time before the card.

Decisions
- A third rank `closing`: shown like `story`, and only it holds the results. Waiting for every story line kept the stay-a-while card back by the 10 s start instruction.
- A closing line waits behind a story line still being read, so such an end can grow by more than 4 s.
- `fairy.done` is talk: it never holds the results.
- The `hideBubble` calls that only made room for a new line are gone (planet-roads, planet-crystals, dragons-flight). Rhythm and aim keep theirs.
- `spellBroken` is not a closing line and stays long.
