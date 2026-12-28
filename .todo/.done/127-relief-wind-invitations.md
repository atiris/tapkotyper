# 127 The wind eases, and the invitations count right

What and why: in 5:1 the second slip in a gust loses the word without limit (`src/game/modes/egg.ts:217`); a scripted child with 25 % wrong keys was at 46 % after 11 minutes. In the invitations (`src/game/modes/meadow-calm.ts:315`) a card with a slip in every word ends with "0 zvieratiek dostalo pozvánku", while the picture brings guests. Spec changed: `.specify/game/mechanics.md`.

Decisions
- Wind: after 2 words lost in a row the next word is at most 4 letters and its gust does not grow stronger; after 4 a slip no longer restarts the word until one is typed. A typed word ends the easing by one step.
- Invitations: guests are counted per word typed right, at most the number of friends in the picture, and at least 1; the text and the picture show the same number.

### Step 1 - Both
- [x] Code, named constants, tests with scripted children (0, 10, 25 % wrong keys): the wind finishes within 7 minutes; the invitations' text equals the guests drawn
- [x] `mechanics.md` still describes both truly

## Finish
`npm run test:affected`; the invitations' end once in the browser.

## Done - 2026-12-28

Shipped: the wind eases after 2 and 4 words lost in a row, the party shows and names the same guests.

Decisions
- An eased gust neither grows stronger nor rushes, a slip only restarts its word. The eased word is one word of at most 4 letters, not a phrase.
- A typed word takes the easing from "slip only counts" back to "short word", and from "short word" to none.
- "Friends in the picture" means one of each kind that got a card (4 at most). The unused `invitationPartyMany` texts are removed.
- The wind test types short words (4 letters, phrases of two), close to what level 5:1 gives.
- `mechanics.md` already described the easing truly; `story-1-scenario.md` now says how the guests are counted.
