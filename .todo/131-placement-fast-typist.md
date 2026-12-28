# 131 The keyboard check lets a good typist through

What and why: 54 stages of at least 25 presses do not fit in 240 s, and a key judged on 6-9 presses fails with one slip (`src/learning/placement.ts:38-48`, `:295`). In a simulation a perfect typist of 300 a minute opened 24 of 62 keys, one of 180 a minute with 97 % 17. Spec changed: `.specify/learning/placement-check.md`.

Decisions
- The 4 minutes, the 89 % rule, the reaction limit and the touch-typing signal stay.
- After a stage where every new key passed, the next takes two groups, after another such stage three (at most 6 new keys); any failed key goes back to one. Each new key still gets at least 6 presses; the stage ends when all have them, at most 14 targets with three groups.
- A key with exactly one wrong press that would fail gets up to 10 presses in the same stage before the verdict; two wrong ones fail as today.
- Three stages in a row without a pass still end the check.

### Step 1 - Stages of several groups [opus]
- [ ] Code as decided; the touch signal gets the same data as before
- [ ] Simulated typists as unit tests (fixed seed, Slovak): perfect 300 a minute opens at least 50 of 62, 180 a minute with 97 % at least 30, a two-finger beginner (45 a minute, 90 %) opens no more than today and the signal still catches a fast two-finger typist; if a number cannot be met, record what is reached and why, do not loosen the rules
- [ ] The get-ready text and the end card still say the truth

## Finish
`npm run test:affected`.
