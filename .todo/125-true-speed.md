# 125 The saved speed is the child's real speed

What and why: a level saves `Speed.cpm` at its last moment (`src/game/runtime.ts:1208`, `:1231`), a smoothed gauge of the last few keys that averages 1/interval. A run with 100 letters a minute saved 133; a steady simulated child of 83 got anything from 92 to 119. The end card, the 14 days, the trend, "faster than last week" and the teacher's table all use it. Spec changed: `.specify/learning/feedback.md`.

Decisions
- The ring keeps the gauge. The saved number is `60 x n / sum of intervals` over exactly the presses the gauge counts (`counted: true` in `src/game/speed.ts:75`): repeated keys, wrong keys and pauses stay out as today, one interval at most `MAX_INTERVAL`.
- `Speed` sums them itself and has `average`; `flushSession` and `finish` use it; runs joined over journey parts are weighted as today. Under 20 counted presses the number is 0 (not shown, not compared).
- The gauge's full mark (`gaugeTop`, from the recent speed) stays a fifth above the usual pace: check that the ring does not jump to full with the lower saved numbers, and compare it on the same measure.
- Old saved days stay as they are; no migration.

### Step 1 - Measure and save
- [ ] Code as decided, unit tests: a steady child at 83 a minute saves 83 +-2 whatever the last keys or the end scene do; bursts save the true mean
- [ ] Every reader of `cpm` checked (`grep -n "cpm" src`): end card, stats, task result, teacher

## Finish
`npm run test:affected`.
