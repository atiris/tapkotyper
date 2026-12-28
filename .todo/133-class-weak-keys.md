# 133 The teacher sees the group's troublesome keys

What and why: weak keys are listed only per student; the summary (`src/screens/teacher/common.ts:72`) has none. And `weakKeys` (`src/learning/stats.ts:192`) always names the three lowest keys, also for a child at 100 %. Spec changed: `.specify/profiles/teacher-links.md`, `.specify/profiles/statistics.md`.

Decisions
- A weak key is one below 94 % recent accuracy (the "ide to" bound in the code, reuse its constant); fewer than three, or none, is a normal answer. With none, the stats page and the teacher see a short kind line instead of keys. The result link carries only such keys.
- The set and class summaries add one line: "Najčastejšie robia problém: ď (7 z 22), y (5 z 22)": keys by the number of students who have them weak, each student once (their newest result in the set), at most 5 keys, at least 2 students each; no line when nothing qualifies. Results made before this change may carry good keys: use the accuracy in the result when it is there.
- No new table, no colours, fits a phone.

### Step 1 - Threshold and the line
- [x] `stats.ts`, `src/share/result.ts`, `common.ts`, `evaluate.ts`; callers of `weakKeys` that need keys to train keep getting some (drills, the check's end card)
- [x] Texts in all languages; unit tests of the count and the threshold

Step 1 notes: there is no class page, so the line sits on a set (its expanded row, its phone page) and on
Studenti with one group chosen (all its students, whatever the search shows). The stats page says the
kind line only once some key has 5 presses, and then offers no drill. A result keeps its stored keys
(checksum); `weakOf` filters them where the teacher sees them. `npm run test:affected` green (65 specs).

## Finish
`npm run test:affected`; the teacher's page with sample results in the browser, desktop and phone width.
