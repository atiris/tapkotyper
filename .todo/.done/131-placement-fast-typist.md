# 131 The keyboard check lets a good typist through

What and why: 54 stages of at least 25 presses do not fit in 240 s, and a key judged on 6-9 presses fails with one slip (`src/learning/placement.ts:38-48`, `:295`). In a simulation a perfect typist of 300 a minute opened 24 of 62 keys, one of 180 a minute with 97 % 17. Spec changed: `.specify/learning/placement-check.md`.

Decisions
- The 4 minutes, the 89 % rule, the reaction limit and the touch-typing signal stay.
- After a stage where every new key passed, the next takes two groups, after another such stage three (at most 6 new keys); any failed key goes back to one. Each new key still gets at least 6 presses; the stage ends when all have them, at most 14 targets with three groups.
- A key with exactly one wrong press that would fail gets up to 10 presses in the same stage before the verdict; two wrong ones fail as today.
- Three stages in a row without a pass still end the check.

### Step 1 - Stages of several groups [opus]
- [x] Code as decided; the touch signal gets the same data as before
- [x] Simulated typists as unit tests (fixed seed, Slovak): perfect 300 a minute opens at least 50 of 62, 180 a minute with 97 % at least 30, a two-finger beginner (45 a minute, 90 %) opens no more than today and the signal still catches a fast two-finger typist; if a number cannot be met, record what is reached and why, do not loosen the rules
- [x] The get-ready text and the end card still say the truth

## Finish
`npm run test:affected`.

## Done - 2026-12-28
Shipped: stages of one, two and three groups, up to 10 presses for a key with one slip, unit tests with simulated typists on the real Slovak words; `npm run test:affected` green.
Reached (simulated typists, median of keys opened, before -> after): perfect 300 a minute 25 -> 53 (at least 50 in each of 40 runs), 180 a minute with 97 % 18 -> 32 (23 to 35 in 40 runs, so a single run can stay under 30), two-finger beginner 3 -> 3. Two-finger typists of 200 and 300 a minute are always caught. One who pecks only off the home row is now always caught (4 of 20 got through before).
Decisions:
- Bigger stages alone reached only 29 and 19 keys, since a word seldom held the new keys. A stage of more groups therefore picks its words (best of 40 tries) for the presses its new keys still need. No rule for passing a key changed.
- A stage of one group picks its words as before: with the new picking there a beginner opened 4 to 5 keys.
- The beginner's mean still rose from 2.6 to 3.4 keys. It is the one-slip rule of this plan (2.7 without it), so it stays.
- The touch signal still reads every press. The words hold fewer near pairs for a fast typist (about 50 instead of 120), far above the 12 it needs.
- The get-ready text and the end card needed no change.
