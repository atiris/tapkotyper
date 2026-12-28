# 121 Caps Lock is named and costs nothing

What and why: with Caps Lock on every letter comes as a capital and counts as a mistake (a test run ended with 7 % accuracy), the key statistics and stars suffer, a key card cannot be finished (`src/game/cards.ts:403`), the layout detector lower-cases and stays silent. Nothing in `src` reads `getModifierState`. Spec changed: `.specify/learning/feedback.md`.

Decisions
- On each keydown `KeyInput` reads `e.getModifierState('CapsLock')`. A letter that is wrong only by its case while Caps Lock is on is dropped: no mistake, no statistics, no streak, no speed, no wrong sound; the target does not move on.
- The first such press shows a story-rank line (plan 117's rank when it is there, else `say`): Slovak "Máš zapnutý Caps Lock. Stlač ho ešte raz a píš ďalej." and lights the Caps Lock key on the on-screen keyboard (also when the keyboard is hidden: only the line). It repeats after 8 s while such presses go on; it ends with the first press without Caps Lock.
- Key cards, the get-ready card, free typing (no mistakes there: only the line, letters are taken as typed), placement check and teacher tasks behave the same. A right capital typed with Shift or Caps Lock is right.

### Step 1 - Detect, tell, do not count
- [x] `src/input/input.ts`, `src/game/runtime.ts` (`onChar` path before `wrongKey`), `src/game/cards.ts`, the key in `src/ui/keyboard-guide.ts`
- [x] The text in all languages with its situation (`.claude/rules/texts.md`)
- [x] Unit tests with synthetic events; an e2e case dispatching events with `modifierCapsLock: true`: accuracy stays 100 %, the line shows, a key card says it too

## Finish
`npm run test:affected`; look at the line and the lit key once in the browser.

## Progress
- 2026-12-28 Step 1 done. tsc, unit suite (833), `i18n --missing` 0, specs caps, narrator, sticky, practice-keys and free-type green. New `e2e/caps.spec.ts` with its `RULES` line.
- Decisions: the slip rule and the 8 s repeat live in `src/input/caps.ts`; the line has `story` rank and leaves the bubble at the first press without Caps Lock; a slip breaks the evenness streak; in free typing any cased letter under Caps Lock brings the line. The get-ready card and control-key cards take no letters as right or wrong by case, so they are unchanged.
- 2026-12-28 Finish: npm run test:affected -- --base 9466451 green (64 e2e specs); line and lit key checked in the browser on a key card and in a level.

## Done - 2026-12-28
Shipped: a letter wrong only by case under Caps Lock costs nothing, the line names Caps Lock and the key lights up. Nothing left out.
