# 129 The computer's keyboard language is named, also on key cards

Depends on: 121-caps-lock.md

What and why: with Windows on English a Slovak child presses the right key for `š` on its card and gets a cross every time, with no reason (`src/game/cards.ts:393`; the detector runs only in play, `src/game/runtime.ts:641`). In play the hint tells the child to change the game's layout, which is wrong for a Slovak keyboard. Spec changed: `.specify/learning/keyboard-layouts.md`.

Decisions
- One `LayoutMismatchDetector` per level run, fed by the cards and by play. On a card one press of the right physical key (`code`) with another layout's character is enough evidence; the cross is not shown for it.
- The text when the suspected layout belongs to another language: first the computer ("Počítač má asi zapnutú inú klávesnicu: {layout}. Prepni ju cez Windows a medzerník."), then the game ("Ak máš naozaj takú klávesnicu, zmeň ju vpravo dole."). On macOS the shortcut is Control and space, on others no shortcut is named. The same language's other variant (QWERTZ/QWERTY) keeps today's text.
- Once per run as today; on a card the line stays while the card is up. The keyboard settings are flagged as today.

### Step 1 - Cards, text
- [ ] `src/keyboard/layouts.ts`, `src/game/runtime.ts`, `src/game/cards.ts`; texts in all languages with their situation
- [ ] Unit tests of the detector with card presses; e2e: `š` card with code `Digit3` and key `3` shows the line, no cross

## Finish
`npm run test:affected`; the card once in the browser.
