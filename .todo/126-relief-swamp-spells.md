# 126 The great swamp and the spells ease after many failures

What and why: `.specify/game/story.md:43` promises that every child finishes every level. The lullaby and the take-off ease (`src/game/modes/dragons-flight.ts:693`, `:848`); 3:5 and 3:4 do not. A scripted child with 25 % wrong keys did not finish either in 11 minutes, with 10-15 % they finish slower. Spec changed: `.specify/game/mechanics.md`.

Decisions
- Great swamp (`src/game/modes/planet.ts`): after 3 spoiled sentences the next has one word less, down to 2 words; after 6 a slip only restarts the current word of the sentence. The three clean words in a row before it: after 4 broken rows a slip takes one step back, not the whole row.
- Spells (`src/game/modes/planet-crystals.ts:493`): after 2 broken pages in a row the next page has a third fewer words (at least 4), after 3 one more mushroom, after 5 slips no longer break the page. A finished page resets to one step easier than before, not to the start.
- The easing is silent: no text, no lower stars rule; accuracy decides the stars as ever. A child under about 10 % mistakes never meets it.
- The take-off at 25 % (bar at 67 % after 11 minutes): one more easing step in the same spirit, only if a scripted run still does not finish in 7 minutes.

### Step 1 - Easing
- [ ] Code as decided, thresholds as named constants
- [ ] Tests driving the modes with scripted children (0, 10, 25 % wrong keys): all finish; 25 % within 7 minutes of play time; 0 % plays the level as today

## Finish
`npm run test:affected`.
