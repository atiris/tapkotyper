# 128 Nothing covers the words, and waiting words can be read

What and why: three places where picture and word collide, found in screenshots. Spec: `.specify/experience/visuals.md` ("high contrast against the scene").

Decisions
- **Meadow 1, 3, 5:** a leaf's label is centred on the leaf (`src/game/modes/meadow.ts:594`) and slides under the character and the gloves (`meadow.ts:289`) before the leaf passes (`kit/approach.ts:83`). The label's left edge stops 12 px right of the gloves while the leaf goes on under it; when two labels would then overlap, the later one keeps its place above or below as labels already do elsewhere.
- **Take-off 4:5:** waiting words are 35 % ink on the pale sky (`kit/copy-row.ts:127`, `dragons-flight.ts:1176`), about 1.85:1. The row gets the light plate the labels use, waiting words at least 4.5:1 there and still clearly quieter than the current one; a slipped word may fade to a trace as today. Other users of the row (invitations, launch) are looked at and stay as they are when they already have a plate.
- **Hero's journey, swamp:** the little dragon hovers exactly where the word label is (`src/game/modes/planet.ts:476`, `kit/hero.ts:88`). He hovers behind the character's shoulder, lower and further back, never under a label up to 12 letters and never outside the left edge.

### Step 1 - Three fixes
- [x] Code; no per-frame text measuring (labels cache their widths)
- [x] Screenshots before and after at 1366x768 and 1024x768, light and dark, judged by a subagent that answers in text

## Finish
`npm run test:affected`; `node scripts/perf.mjs --machine slow --low --budget --only meadow-1,valley-5`.

## Done - 2026-12-28
- Meadow: a word stops 12 px right of the gloves (`GLOVES_REACH`), its leaf flies on under it. With no time pressure the waiting leaves share one place, so their labels stack; in timed play they are spread out.
- Take-off: `drawRow` got a `plate` option, used only by the dragons' flight (the other rows already stand on a plate or card); waiting words are 72 % ink there (about 4.8:1).
- Swamp: the little dragon hovers behind the shoulder (lift 0.4 of Tapko's height, 125 px back), never left of x 50. The unit test and `.specify/game/heros-journey.md` follow.
- Verified: `npm run test:affected`, slow-low frame budget of meadow-1 and valley-5, before/after screenshots at 1366x768 and 1024x768 in light and dark.
