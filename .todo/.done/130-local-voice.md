# 130 Only voices of the device read aloud

What and why: `pickVoice` (`src/audio/speech.ts:6`) falls back to an online voice when the device has none for the language, and what the child types in "Just typing" would then leave the browser. `.specify/experience/privacy.md` promises the voice on the device. The owner decided on 2026-12-28: only voices of the device; **the visit counter stays exactly as it is** (no own copy, no CSP).

### Step 1 - Local voices
- [x] `pickVoice` returns only a voice with `localService`; no `speak` without a chosen voice (else the browser picks one itself)
- [x] Without one the game behaves as it already does without any voice: the reading button hides, a dictation becomes copy typing and says so. Check each place that asks whether a voice exists, also voices that load late
- [x] The parent's settings, where reading aloud is set: one line when the device has no voice for the language, that one can be added in the computer's language settings; all languages
- [x] Unit tests: online only gives null, a mix gives the local one

## Finish
`npm run test:affected`.

## Done - 2026-12-28
Shipped: `pickVoice` returns only a voice of the device; the settings say when the language has none; unit tests; `npm run test:affected` green (62 specs); settings and practice window checked in the browser.
Decisions:
- The practice window shows or hides its dictation choice when voices load late, not only when it opens.
- A level settles its way of typing before the tip is picked, so a run without a voice gets no listening tip.
- "level.noVoice" texts are kept: they already say what the child sees.
- The visit counter is untouched. Nothing left out.
