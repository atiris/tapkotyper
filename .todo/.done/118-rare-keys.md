# 118 Rare letters and digits come often while they are being learned

What and why: `pickReal` (`src/words/words.ts:417`) weighs 16 random words, so a focus letter held by few words is usually not among them; digits get no focus (`words.ts:329`, 15 % of targets shared by all digits). Measured over 20 three-word targets: ŕ 0.4 presses, ĺ 0.8, ď 1.7, digit 6 1.1, while `e` gets 44 and a key needs 25 to be ready. Letters that no word holds (`q`, `w` in Slovak) keep 20 % of targets nonsense for good (`STRAY_SHARE`). Spec changed: `.specify/learning/words.md`.

Decisions
- With a focus letter, half of the sample comes from the pool words that hold it (fitting the length; when none fits, the shortest that hold it); the weights and the `recent` rule stay. Goal: at least 8 presses of the focus letter per 20 three-word targets for every Slovak, Czech and English letter some word holds, and never more than 60 % of words with it.
- Digits in focus: 45 % of targets are digit groups and half of a group's digits are the focus digit; without a digit in focus the 15 % stays.
- Stray letters: 20 % while the letter is in focus or not mastered, 4 % once mastered. Capitals and accents are not added to stray words.
- Dictation, sentences and drills keep their rules.

### Step 1 - The generator
- [x] Index of pool words per letter, built once per `WordSource`; `pickReal` (replaces the one-focus-word addition of plan 115), the digit group and the stray share as decided
- [x] Unit tests with a fixed seed measuring the numbers above for sk, cs and en over the lesson path; `src/words/words.test.ts` has the pattern
- [x] Generating a target stays under 1 ms on average in the test

## Finish
`npm run test:affected`.

## Done - 2026-12-28
Every letter a word holds now gets 16 or more presses per 20 targets (was 0.4 for ŕ); a target takes about 0.05 ms. `npm run test:affected` green.

Decisions taken while implementing:
- The old 3x score for words with the focus letter is gone, and the other half of the sample is drawn from words without it. With both kept, about 90 % of words held the letter, against the 60 % cap. The per-key weights and the `recent` rule stay.
- When a small list's words with the focus letter are used up (only `gala` holds an early Slovak g), half of the picks are made-up words with the letter. Without this g got 2.3 presses.
- The 60 % cap is tested only once the known letters make 40 dictionary words; before that targets are letter patterns and made-up words (`a` in lesson 4 is in about 80 %).
- A repeated digit group is redrawn as `recent`, so groups come a little under 45 %.
- `WordOptions.mastered` carries the mastered keys; the levels and the parrot pass it.
