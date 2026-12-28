# 128 Nothing covers the words, and waiting words can be read

What and why: three places where picture and word collide, found in screenshots. Spec: `.specify/experience/visuals.md` ("high contrast against the scene").

Decisions
- **Meadow 1, 3, 5:** a leaf's label is centred on the leaf (`src/game/modes/meadow.ts:594`) and slides under the character and the gloves (`meadow.ts:289`) before the leaf passes (`kit/approach.ts:83`). The label's left edge stops 12 px right of the gloves while the leaf goes on under it; when two labels would then overlap, the later one keeps its place above or below as labels already do elsewhere.
- **Take-off 4:5:** waiting words are 35 % ink on the pale sky (`kit/copy-row.ts:127`, `dragons-flight.ts:1176`), about 1.85:1. The row gets the light plate the labels use, waiting words at least 4.5:1 there and still clearly quieter than the current one; a slipped word may fade to a trace as today. Other users of the row (invitations, launch) are looked at and stay as they are when they already have a plate.
- **Hero's journey, swamp:** the little dragon hovers exactly where the word label is (`src/game/modes/planet.ts:476`, `kit/hero.ts:88`). He hovers behind the character's shoulder, lower and further back, never under a label up to 12 letters and never outside the left edge.

### Step 1 - Three fixes
- [ ] Code; no per-frame text measuring (labels cache their widths)
- [ ] Screenshots before and after at 1366x768 and 1024x768, light and dark, judged by a subagent that answers in text

## Finish
`npm run test:affected`; `node scripts/perf.mjs --machine slow --low --budget --only meadow-1,valley-5`.
