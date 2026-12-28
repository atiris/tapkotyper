import { STAR_STEPS } from '../game/levels';
import { type Finger, type Layout, LAYOUTS, homeKey, stepsFor } from '../keyboard/layouts';
import type { LayoutId } from '../storage/schema';
import type { WordSource } from '../words/words';
import { ACCURACY, DIACRITICS, SPACE, lessonGroups, median, reactionLimit, shiftKeyOf } from './lessons';

/**
 * The placement check ("Check how I know the keyboard"): a calm copy run in stages along the lesson
 * order. Each new key of a stage passes on its own presses (accuracy and reaction); a key that fails
 * stays out of the later stages' words, and the check goes on until three stages in a row pass no key,
 * the order ends, the time is up or the touch-typing signal fails.
 */

/** One press of the check: the character the target expected, right or wrong, when (ms) and where in which target. */
export interface PlacementPress {
  ch: string;
  ok: boolean;
  /** Reaction ms (since the press before), as the key statistics measure it. */
  rt: number;
  /** `performance.now()` ms of the press. */
  at: number;
  /** The target's id and the place of the character in it. */
  target: number;
  pos: number;
}

/** One stage: its new keys (one to three lesson groups) in focus, the words from the keys passed so far and the new ones. */
export interface PlacementStage {
  fresh: string[];
  keys: string[];
}

/** The groups the stages take their new keys from: the lesson groups, without diacritics when the parent turned them off. */
export function placementGroups(layout: LayoutId, noDiacritics: boolean): string[][] {
  return lessonGroups(layout).map((g) => g.filter((k) => !(noDiacritics && DIACRITICS.has(k)))).filter((g) => g.length);
}

/** Presses a stage needs at least, presses of each of its new keys, and of a new key that one slip alone would fail. */
export const STAGE_PRESSES = 25;
export const STAGE_FOCUS_PRESSES = 6;
export const STAGE_SLIP_PRESSES = 10;
/** The most targets of a stage of one, two and three groups; three is the most groups a stage takes. */
export const STAGE_TARGETS = [8, 11, 14];
/** Targets tried for each one shown: in a stage of one group, and in one of more, where a press a new key still needs weighs NEED_WEIGHT far contrast pairs. */
const TRIES = 5;
const TRIES_MORE = 40;
const NEED_WEIGHT = 20;
/** Stages in a row without a passed key that end the check. */
export const STAGE_MISSES = 3;
/** Seconds of typing after which the check ends at the latest. */
export const PLACEMENT_SECONDS = 240;
/** A new key's accuracy in its stage: the ready rule's. */
export const KEY_ACCURACY = ACCURACY.fair;
/** A key of this run is weak under the three-star accuracy. */
export const STAGE_ACCURACY = STAR_STEPS.find((s) => s.stars === 3)!.from;

/** The lesson keys a typed character trains: the letter (lower case) and, for a capital, its Shift. */
export function lessonKeysOf(layout: LayoutId, ch: string): string[] {
  const shift = shiftKeyOf(LAYOUTS[layout], ch);
  return shift ? [ch.toLowerCase(), shift] : [ch];
}

/** Reaction times of correct presses that are not the first key of a target (that one is reading time). */
const typingRts = (presses: PlacementPress[]): number[] => presses.filter((x) => x.ok && x.pos > 0).map((x) => x.rt);

/** The median reaction of the check's correct presses (first keys of targets left out), Infinity without any. */
export function placementReaction(presses: PlacementPress[]): number {
  return median(typingRts(presses));
}

/** The presses of a stage that train `key` (a capital trains its letter and its Shift). */
const pressesOf = (presses: PlacementPress[], key: string, layout: LayoutId) => presses.filter((x) => lessonKeysOf(layout, x.ch).includes(key));

/**
 * A new key passes on its own presses in the stage: at least "almost" right (ACCURACY.fair) and the median reaction of its
 * right presses (not the first key of a target) within the limit; without such presses the reaction
 * does not decide. Presses of other keys do not count.
 */
export function keyPasses(presses: PlacementPress[], key: string, layout: LayoutId, difficulty: number): boolean {
  const own = pressesOf(presses, key, layout);
  if (!own.length) return false;
  const rts = typingRts(own);
  return own.filter((x) => x.ok).length / own.length >= KEY_ACCURACY && (!rts.length || median(rts) <= reactionLimit(difficulty));
}

/** Presses a new key still needs for its verdict: up to the least number, or more when its only wrong press would fail it. */
function pressesLeft(presses: PlacementPress[], key: string, layout: LayoutId): number {
  const own = pressesOf(presses, key, layout);
  const slip = own.filter((x) => !x.ok).length === 1 && (own.length - 1) / own.length < KEY_ACCURACY;
  return Math.max(0, (slip ? STAGE_SLIP_PRESSES : STAGE_FOCUS_PRESSES) - own.length);
}

// ---- the touch-typing signal ---------------------------------------------------------------

/**
 * The limits of the touch-typing signal. `fit`: the signal fails when the travel from the previous
 * key explains the intervals this much better than the ten-finger reach does. `contrast`: it fails
 * when near same-finger pairs are not slower than far pairs of two fingers by at least this ratio.
 * A measure decides only with enough intervals (`minIntervals`, `minPairs` in each contrast group).
 */
export const TOUCH_SIGNAL = {
  fit: 0.2,
  contrast: 0.95,
  minIntervals: 60,
  minPairs: 12,
  /** Longer intervals are pauses, not typing. */
  pauseMs: 2500,
  /** A near pair is at most this far apart, a far pair at least this far (key widths). */
  nearMax: 1.5,
  farMin: 2,
} as const;

/** Where a key sits (key widths from the left edge, rows from the top) and which finger types it. */
export interface KeySpot {
  x: number;
  y: number;
  finger: Finger;
}

/** The spot of a character typed with one key and no Shift (its middle, in key units from the row's left edge); null for anything else (capitals, dead keys, space). */
export function keySpot(layout: Layout, ch: string): KeySpot | null {
  if (ch === SPACE) return null;
  const steps = stepsFor(layout, ch);
  if (steps.length !== 1 || steps[0].shift) return null;
  for (let y = 0; y < 4; y++) {
    let x = 0;
    for (const d of layout.rows[y]) {
      x += d.x ?? 0;
      const w = d.w ?? 1;
      if (d.code === steps[0].code) return { x: x + w / 2, y, finger: d.finger };
      x += w;
    }
  }
  return null;
}

const distance = (a: KeySpot, b: KeySpot) => Math.hypot(a.x - b.x, a.y - b.y);
const handOf = (f: Finger) => (f <= 4 ? 0 : 1);

/** One interval between two keys of a word typed right one after the other. */
export interface Interval {
  from: string;
  to: string;
  ms: number;
}

/**
 * The intervals the signal reads: correct presses right after the correct press of the character
 * before them in the same word (the first key of a word is reading time), no pauses.
 */
export function intervals(presses: PlacementPress[]): Interval[] {
  const out: Interval[] = [];
  for (let i = 1; i < presses.length; i++) {
    const a = presses[i - 1], b = presses[i];
    if (!a.ok || !b.ok || a.target !== b.target || b.pos !== a.pos + 1 || a.ch === SPACE || b.ch === SPACE) continue;
    const ms = b.at - a.at;
    if (ms > 0 && ms <= TOUCH_SIGNAL.pauseMs) out.push({ from: a.ch, to: b.ch, ms });
  }
  return out;
}

/** A pair of keys as the signal sees it: same hand, the pecking travel and the ten-finger cost. */
interface Pair {
  sameHand: boolean;
  sameFinger: boolean;
  offHome: boolean;
  travel: number;
  /** Distance of the second key from its finger's home key, plus one for a pair on one finger. */
  cost: number;
}

function pairOf(layout: Layout, from: string, to: string): Pair | null {
  const a = keySpot(layout, from), b = keySpot(layout, to);
  if (!a || !b || from === to) return null;
  const home = (s: KeySpot) => {
    const h = homeKey(layout, s.finger);
    return h ? keySpot(layout, h) ?? s : s;
  };
  const sameFinger = a.finger === b.finger;
  return {
    sameHand: handOf(a.finger) === handOf(b.finger),
    sameFinger,
    offHome: homeKey(layout, a.finger) !== from || homeKey(layout, b.finger) !== to,
    travel: distance(a, b),
    cost: distance(b, home(b)) + (sameFinger ? 1 : 0),
  };
}

/** Which contrast group a pair is in: near on one finger, far on two fingers (one of the keys off its home key), or none. */
export function contrastGroup(layout: Layout, from: string, to: string): 'near' | 'far' | null {
  const p = pairOf(layout, from, to);
  if (!p || !p.sameHand || !p.offHome) return null;
  if (p.sameFinger && p.travel <= TOUCH_SIGNAL.nearMax) return 'near';
  if (!p.sameFinger && p.travel >= TOUCH_SIGNAL.farMin) return 'far';
  return null;
}

/** Contrast pairs in a target: how many near and far pairs its words hold. */
export function contrastPairs(layout: Layout, target: string): { near: number; far: number } {
  const n = { near: 0, far: 0 };
  const chars = [...target];
  for (let i = 1; i < chars.length; i++) {
    const g = contrastGroup(layout, chars[i - 1], chars[i]);
    if (g) n[g]++;
  }
  return n;
}

/** Average ranks (ties share their rank). */
function ranks(v: number[]): number[] {
  const order = v.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(v.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}

/** Spearman's rank correlation; 0 when either side does not vary. */
export function spearman(a: number[], b: number[]): number {
  const ra = ranks(a), rb = ranks(b);
  const ma = ra.reduce((s, x) => s + x, 0) / ra.length, mb = rb.reduce((s, x) => s + x, 0) / rb.length;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb);
    da += (ra[i] - ma) ** 2;
    db += (rb[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Both measures (null when a measure has too few intervals) and the decision. */
export interface TouchSignal {
  fit: number | null;
  contrast: number | null;
  pass: boolean;
}

/**
 * Does the timing look like ten fingers that do not need the eyes? Measured against the student's
 * own times only (ranks and ratios), so the tempo does not matter. `fit`: the rank correlation of
 * the same-hand intervals with the pecking travel minus the one with the ten-finger cost; `contrast`:
 * the median of near same-finger pairs over the median of far two-finger pairs.
 */
export function touchSignal(presses: PlacementPress[], layoutId: LayoutId): TouchSignal {
  const layout = LAYOUTS[layoutId];
  const pairs = intervals(presses).flatMap((iv) => {
    const p = pairOf(layout, iv.from, iv.to);
    return p && p.sameHand ? [{ ...p, ms: iv.ms, group: contrastGroup(layout, iv.from, iv.to) }] : [];
  });
  const L = TOUCH_SIGNAL;
  const ms = pairs.map((p) => p.ms);
  const fit = pairs.length >= L.minIntervals ? spearman(ms, pairs.map((p) => p.travel)) - spearman(ms, pairs.map((p) => p.cost)) : null;
  const near = pairs.filter((p) => p.group === 'near').map((p) => p.ms), far = pairs.filter((p) => p.group === 'far').map((p) => p.ms);
  const contrast = near.length >= L.minPairs && far.length >= L.minPairs ? median(near) / median(far) : null;
  return { fit, contrast, pass: !(fit !== null && fit >= L.fit) && !(contrast !== null && contrast < L.contrast) };
}

// ---- the check -----------------------------------------------------------------------------

/** How the check ended: the order is through, three stages in a row passed no key, the timing looked like eyes on the keys, or the time ran out. */
export type PlacementEnd = 'all' | 'misses' | 'signal' | 'time';

/**
 * The check's course: presses come in, after each target it decides whether the stage goes on, or
 * judges its new keys one by one and the next stage starts or the check ends. While every new key
 * passes, the next stage takes one group more (at most three); a failed key brings back one group.
 */
export class PlacementCheck {
  readonly groups: string[][];
  readonly presses: PlacementPress[] = [];
  /** The first group of the current stage. */
  at = 0;
  /** How many groups the current stage takes. */
  private span = 1;
  /** The keys passed so far, in lesson order. */
  readonly passed: string[] = [];
  /** Stages in a row that passed no key. */
  misses = 0;
  end: PlacementEnd | null = null;
  signal: TouchSignal = { fit: null, contrast: null, pass: true };
  private stageFrom = 0;
  private targets = 0;

  constructor(readonly layout: LayoutId, noDiacritics: boolean, readonly difficulty: number) {
    this.groups = placementGroups(layout, noDiacritics);
  }

  /**
   * The current stage: its new keys, and the words from the keys passed so far and the new ones. The first
   * group's keys (every new player's, the words cannot do without them) stay in the words even when one failed.
   */
  get current(): PlacementStage {
    const fresh = this.groups.slice(this.at, this.at + this.span).flat();
    const before = new Set([...this.groups[0], ...this.passed].filter((k) => !fresh.includes(k)));
    return { fresh, keys: [...before, ...fresh] };
  }

  /**
   * The next target from the stage's words: of a few tries the one with the most contrast pairs (near
   * on one finger counts double). A stage of more groups also looks for the presses its new keys still
   * need and weighs them by the length, or its rare keys would eat up the time.
   */
  nextTarget(source: Pick<WordSource, 'next' | 'refocus'>, words: number, min: number): string {
    const { fresh } = this.current, more = this.span > 1;
    const own = this.presses.slice(this.stageFrom);
    const left = more ? fresh.map((key) => ({ key, n: pressesLeft(own, key, this.layout) })).filter((x) => x.n) : [];
    source.refocus(left.length ? left.map((x) => x.key) : fresh);
    const score = (w: string) => {
      const { near, far } = contrastPairs(LAYOUTS[this.layout], w);
      if (!more) return 2 * near + far;
      const typed = [...w].flatMap((ch) => lessonKeysOf(this.layout, ch));
      const need = left.reduce((s, { key, n }) => s + Math.min(n, typed.filter((k) => k === key).length), 0);
      return (NEED_WEIGHT * need + 2 * near + far) / w.length;
    };
    const tries = Array.from({ length: more ? TRIES_MORE : TRIES }, () => source.next(new Set(), undefined, words, min));
    return tries.map((w) => ({ w, s: score(w) })).reduce((a, b) => (b.s > a.s ? b : a)).w;
  }

  press(p: PlacementPress): void {
    if (!this.end) this.presses.push(p);
  }

  /** A target is typed: the stage goes on, or its new keys are judged and the next stage starts or the check ends. Returns whether the check goes on. */
  targetDone(): boolean {
    if (this.end) return false;
    this.targets++;
    const own = this.presses.slice(this.stageFrom);
    const { fresh } = this.current;
    const enough = fresh.every((k) => !pressesLeft(own, k, this.layout));
    if (this.targets < STAGE_TARGETS[this.span - 1] && (own.length < STAGE_PRESSES || !enough)) return true;
    this.signal = touchSignal(this.presses, this.layout);
    if (!this.signal.pass) this.end = 'signal';
    else {
      const won = fresh.filter((k) => keyPasses(own, k, this.layout, this.difficulty));
      this.passed.push(...won);
      this.misses = won.length ? 0 : this.misses + 1;
      this.at += this.span;
      this.span = won.length === fresh.length ? Math.min(STAGE_TARGETS.length, this.span + 1) : 1;
      this.stageFrom = this.presses.length;
      this.targets = 0;
      if (this.misses >= STAGE_MISSES) this.end = 'misses';
      else if (this.at >= this.groups.length) this.end = 'all';
    }
    return !this.end;
  }

  /** The time is up: the stage being typed does not count. */
  stop(): void {
    if (this.end) return;
    this.signal = touchSignal(this.presses, this.layout);
    this.end = this.signal.pass ? 'time' : 'signal';
  }

  /**
   * The keys the check opens: every passed key; none when the signal failed, and none when no key
   * beyond the first group passed (its keys are every new player's, and its few presses prove nothing).
   */
  get keys(): string[] {
    if (this.end === 'signal' || !this.passed.some((k) => !this.groups[0].includes(k))) return [];
    return [...this.passed];
  }

  /** Share of the groups done, for the progress bar. */
  get progress(): number {
    return this.end ? 1 : this.at / this.groups.length;
  }
}

// ---- the result ----------------------------------------------------------------------------

/** Presses a key needs in the run to be ranked strong or weak, and how many of each are shown. */
export const RANKED_PRESSES = 5;
export const RANKED_MAX = 5;

/**
 * The strong and weak keys of this run (not the stored statistics): every key with enough presses,
 * ranked by accuracy, then by its median reaction against the limit. Weak: under the stage accuracy
 * or slower than the limit; strong: the rest.
 */
export function strongWeak(presses: PlacementPress[], layout: LayoutId, difficulty: number): { strong: string[]; weak: string[] } {
  const by = new Map<string, PlacementPress[]>();
  for (const x of presses) for (const k of lessonKeysOf(layout, x.ch)) by.set(k, [...(by.get(k) ?? []), x]);
  const limit = reactionLimit(difficulty);
  const rows = [...by].filter(([, list]) => list.length >= RANKED_PRESSES).map(([key, list]) => {
    const rts = typingRts(list);
    return { key, accuracy: list.filter((x) => x.ok).length / list.length, speed: rts.length ? median(rts) / limit : 1 };
  });
  rows.sort((a, b) => b.accuracy - a.accuracy || a.speed - b.speed);
  const weak = (r: (typeof rows)[number]) => r.accuracy < STAGE_ACCURACY || r.speed > 1;
  return {
    strong: rows.filter((r) => !weak(r)).slice(0, RANKED_MAX).map((r) => r.key),
    weak: rows.filter(weak).reverse().slice(0, RANKED_MAX).map((r) => r.key),
  };
}

/** The auto difficulty after a check: the highest up to `max` whose reaction limit leaves a fifth to spare over the check's reaction; never lower. */
export function placementDifficulty(current: number, reaction: number, max: number): number {
  for (let d = max; d > current; d--) if (reactionLimit(d) >= 1.2 * reaction) return d;
  return current;
}

/** A level in the first world went so well (accuracy, reaction of correct presses) that the turtle offers the check. */
export const OFFER_ACCURACY = ACCURACY.great;
export const OFFER_REACTION = 0.7;

export function offersPlacement(accuracy: number, rts: number[], difficulty: number): boolean {
  return rts.length > 0 && accuracy >= OFFER_ACCURACY && median(rts) <= OFFER_REACTION * reactionLimit(difficulty);
}
