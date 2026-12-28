# 127 The wind eases, and the invitations count right

What and why: in 5:1 the second slip in a gust loses the word without limit (`src/game/modes/egg.ts:217`); a scripted child with 25 % wrong keys was at 46 % after 11 minutes. In the invitations (`src/game/modes/meadow-calm.ts:315`) a card with a slip in every word ends with "0 zvieratiek dostalo pozvánku", while the picture brings guests. Spec changed: `.specify/game/mechanics.md`.

Decisions
- Wind: after 2 words lost in a row the next word is at most 4 letters and its gust does not grow stronger; after 4 a slip no longer restarts the word until one is typed. A typed word ends the easing by one step.
- Invitations: guests are counted per word typed right, at most the number of friends in the picture, and at least 1; the text and the picture show the same number.

### Step 1 - Both
- [ ] Code, named constants, tests with scripted children (0, 10, 25 % wrong keys): the wind finishes within 7 minutes; the invitations' text equals the guests drawn
- [ ] `mechanics.md` still describes both truly

## Finish
`npm run test:affected`; the invitations' end once in the browser.
