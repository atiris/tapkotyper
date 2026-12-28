# 130 Only voices of the device read aloud

What and why: `pickVoice` (`src/audio/speech.ts:6`) falls back to an online voice when the device has none for the language, and what the child types in "Just typing" would then leave the browser. `.specify/experience/privacy.md` promises the voice on the device. The owner decided on 2026-12-28: only voices of the device; **the visit counter stays exactly as it is** (no own copy, no CSP).

### Step 1 - Local voices
- [ ] `pickVoice` returns only a voice with `localService`; no `speak` without a chosen voice (else the browser picks one itself)
- [ ] Without one the game behaves as it already does without any voice: the reading button hides, a dictation becomes copy typing and says so. Check each place that asks whether a voice exists, also voices that load late
- [ ] The parent's settings, where reading aloud is set: one line when the device has no voice for the language, that one can be added in the computer's language settings; all languages
- [ ] Unit tests: online only gives null, a mix gives the local one

## Finish
`npm run test:affected`.
