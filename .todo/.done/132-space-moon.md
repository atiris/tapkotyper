# 132 No moon in the repeating space layer

What and why: `public/assets/bg-space-near.webp` holds one big teal moon, so two or more identical ones drift over every level of world 2, and it looks like the planets that carry words. `.specify/experience/visuals.md:13`: no single planet in repeating skies.

Decisions: retouch, do not generate a new picture. The raw file is `assets-src/bg-space-near.jpg` (not committed): keep a copy `bg-space-near.orig.jpg` beside it, cover the moon with a soft-edged patch of the layer's own background from the same picture (no asteroid in it, matching brightness), then `npm run assets`. The left and right edges stay untouched. The raw file missing: write `## Blocked`.

### Step 1 - Retouch
- [x] A scratch script with the image library `scripts/assets.mjs` uses; only `bg-space-near.webp` and its manifest line change in git
- [x] A subagent compares before and after at full size (no visible patch, no seam, no doubled star groups) and answers in text
- [x] A line in `assets-src/PROMPTS.md`, "Lessons from generating": the near space layer without a single large body

## Finish
`npm run test:affected`; one screenshot of 2:1 at 1366x768 for the owner, its path in the reply.

## Done - 2026-12-28
Shipped: the moon is painted out of the raw `bg-space-near.jpg` with the key color taken 200 px to
its left (flat magenta, no asteroid there) and `bg-space-near.webp` rebuilt. The manifest line stayed
the same (same size). The subagent comparison passed, `npm run test:affected` is green, level 2:1
checked in the browser.
Decision: the untouched copy is `assets-src/bg-old/bg-space-near.orig.jpg`, not beside the raw file,
because `npm run assets` would turn a file beside it into an extra web picture.
