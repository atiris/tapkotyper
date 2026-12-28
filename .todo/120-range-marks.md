# 120 The target range brings the marks and digits it is offered for

Depends on: 118-rare-keys.md

What and why: when `.` `,` `?` `!` `:` `-` or a digit holds the next key back, the game sends the child to the range, but it asks for single words (`src/game/modes/aim.ts:277`) and a single word never gets a mark (`WordSource.candidate` returns before `punctuate`); `pickWord` (`aim.ts:65`) prefers the asked length, which digit groups miss. A simulated child had 0 presses of `.` after 60 runs. Spec changed: `.specify/game/target-practice.md`.

Decisions
- A trained end mark (`.` `?` `!`) stands right after a short word (`kolo.`); `,` `:` `-` stand after or inside a two-word target only when space is known (`syr, med`), else after the word. The mark counts to the word's length for its time, not for `pickWord`'s length.
- With marks or digits among the trained keys, 2 of a throw's 5 words carry one; with only such keys trained, 3 of 5. Digit groups are 2-3 digits and are not dropped for their length.
- The launch word stays a plain word. No sentences, no capitals added.

### Step 1 - Words of a throw
- [ ] The word source gives a marked single word on request; `aim.ts` asks for it as decided
- [ ] Unit tests: 10 throws training `.` hold at least 15 of them, the same for `?` and for a digit; letters-only training is unchanged

## Finish
`npm run test:affected`; one range run in the browser with `.` as the held key: the ring labels fit, nothing overlaps.
