# 119 More words with ŕ, ĺ, x, w and other rare letters

Depends on: 118-rare-keys.md

What and why: the Slovak list has 1 word with ŕ (`tŕň`), 7 with ĺ, 16 with x, none with w; the Czech one 1 with w and 7 with x. The focus rule of plan 118 then repeats the same word.

Decisions: real, everyday words a child of 10-15 knows, base or common inflected forms, 3-10 letters, no names, no rude or sad words, checked against the blocked words and the dictation rules. Target: Slovak ŕ at least 12 (vŕba, vŕta, vŕtačka, ...; not mŕtvy), ĺ 20 (stĺp, kĺb, tĺk, vĺča, dĺžka, hĺbka, ...), x 25, w 8 (web, wifi, kiwi, ...); Czech w 8, x 20, ď 20, ť 20. Inflected forms of the same word count at most three times. `q` stays with made-up words.

### Step 1 - The lists
- [ ] Never read `public/words/*.json` whole: a scratch script lists the words with each letter, adds the new ones in the file's own order and format, and checks for duplicates
- [ ] Every added word is a correct word of the language; when unsure, leave it out
- [ ] A unit test holds the minimum counts for sk and cs

## Finish
`npm run test:affected`.
