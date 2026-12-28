import { advanceLesson } from '../learning/lessons';
import { type PlacementCheck, placementDifficulty, placementReaction } from '../learning/placement';
import type { CompanionKind, Profile } from '../storage/schema';
import { JOURNEY_STAR_STEPS, type LevelDef, STAR_STEPS, starsFor } from './levels';
import { type BadgeTier, badgeTier, grantAccessories, grantCompanions } from './rewards';
import type { Style } from './typing';

export interface LevelResult {
  /** Stars, saved and counted. */
  stars: number;
  accuracy: number;
  chars: number;
  errors: number;
  cpm: number;
  seconds: number;
  newKeys: string[];
  newAccessories: string[];
  newCompanions: CompanionKind[];
  /** The world finished with this level (super-obstacle), else null. */
  worldDone: number | null;
  /** Speed compared with the sessions of a week ago, as a ratio (null = no data). */
  trend: number | null;
  /** An automatic step up earned with this level (a new medal), else null. */
  growth: GrowthStep | null;
  /** The child typed too few keys for the accuracy to say anything. */
  fewKeys: boolean;
  /** The world's badge, when this level earned it (`upgrade` false) or made it better. */
  badge: { world: number; tier: BadgeTier; upgrade: boolean } | null;
  /** A dictation or memory run: targets the child typed without the target shown again, of all. */
  byStyle?: { style: Exclude<Style, 'copy'>; clean: number; total: number };
}

/** What the runtime measured in one run. */
export type RunStats = Pick<LevelResult, 'accuracy' | 'chars' | 'errors' | 'cpm' | 'seconds' | 'byStyle'>;

/** A hero's journey so far: its finished parts as one run, and the targets typed of those typed or let pass. */
export interface JourneyRun {
  stats: RunStats | null;
  typed: number;
  resolved: number;
}

export const newJourneyRun = (): JourneyRun => ({ stats: null, typed: 0, resolved: 0 });

/** Two runs as one: keys and typing time added up, the accuracy of all keys, the speed weighted by typing time, of the runs that have one. */
export function joinRuns(a: RunStats, b: RunStats): RunStats {
  const chars = a.chars + b.chars, errors = a.errors + b.errors, seconds = a.seconds + b.seconds;
  const timed = (a.cpm ? a.seconds : 0) + (b.cpm ? b.seconds : 0);
  return {
    chars, errors, seconds,
    accuracy: chars + errors ? chars / (chars + errors) : 1,
    cpm: timed ? Math.round((a.cpm * a.seconds + b.cpm * b.seconds) / timed) : Math.max(a.cpm, b.cpm),
  };
}

export interface GrowthStep {
  kind: 'difficulty' | 'wordLen';
  /** New difficulty, or the new longest word. */
  value: number;
  /** Medal number (1 = first step). */
  medal: number;
}

/** Automatic steps stop here; higher values stay a parent's choice. */
export const AUTO_DIFFICULTY_MAX = 8;
export const AUTO_WORD_MAX = 9;
/** Accuracy a level needs for its time to count toward the next step. */
const GROWTH_ACCURACY = 0.9;
/** Share of a level's targets the child typed (not let pass) for its time to count. */
export const GROWTH_TYPED_SHARE = 0.85;
/** Fewer keys in a story level earn one star: their accuracy says nothing. */
export const MIN_OWN_KEYS = 5;

/** Seconds of good play for the next step: 4 minutes, then one more for each step. */
export function growthNeed(step: number): number {
  return 240 + step * 60;
}

/**
 * Automatic difficulty and word length: good play time (accurate, and few targets let
 * pass) collects, and when there is enough, one setting goes up by one step (they take turns).
 */
export function grow(p: Profile, seconds: number, accuracy: number, typedShare: number): GrowthStep | null {
  const s = p.settings;
  const options: GrowthStep['kind'][] = [];
  if (s.autoDifficulty && s.difficulty < AUTO_DIFFICULTY_MAX) options.push('difficulty');
  if (s.autoWordLen && s.wordLen[1] < AUTO_WORD_MAX) options.push('wordLen');
  if (!options.length || accuracy < GROWTH_ACCURACY || typedShare < GROWTH_TYPED_SHARE) return null;
  p.progress.growthSeconds += Math.round(seconds);
  if (p.progress.growthSeconds < growthNeed(p.progress.growth)) return null;
  const kind = options[p.progress.growth % options.length];
  p.progress.growthSeconds = 0;
  p.progress.growth++;
  let value: number;
  if (kind === 'difficulty') value = ++s.difficulty;
  else {
    value = s.wordLen[1] + 1;
    // The shortest words grow slowly too, so long words really appear.
    s.wordLen = [Math.max(s.wordLen[0], Math.min(4, value - 4)), value];
  }
  return { kind, value, medal: p.progress.growth };
}

/**
 * Applies a finished level to the profile. Unlocks keys, worlds and accessories.
 * `typedShare`: targets the child typed / targets typed or let pass.
 */
export function completeLevel(p: Profile, def: LevelDef, r: RunStats, typedShare: number): LevelResult {
  // Accuracy of a handful of keys says nothing; such a level earns one star and no growth time.
  const fewKeys = def.kind !== 'practice' && r.chars + r.errors < MIN_OWN_KEYS;
  // A hero's journey (`r` is all its parts together) has stricter stars.
  const steps = def.journey ? JOURNEY_STAR_STEPS : STAR_STEPS;
  const stars = fewKeys ? 1 : starsFor(r.accuracy, steps);
  let worldDone: number | null = null;
  let badge: LevelResult['badge'] = null;
  if (def.kind !== 'practice') {
    p.progress.levelsFinished++;
    p.progress.starsEarned += stars;
  }
  // Not a level of its world: it changes neither the badge nor which levels open.
  if (def.journey) p.progress.levels[def.id] = Math.max(p.progress.levels[def.id] ?? 0, stars);
  if (def.index >= 0 && def.kind !== 'practice') {
    const before = badgeTier(p, def.world);
    p.progress.levels[def.id] = Math.max(p.progress.levels[def.id] ?? 0, stars);
    if (def.isSuper && !p.progress.worldsDone.includes(def.world)) {
      p.progress.worldsDone.push(def.world);
      worldDone = def.world;
    }
    const tier = badgeTier(p, def.world);
    if (tier && tier !== before) badge = { world: def.world, tier, upgrade: before !== null };
  }
  const newKeys = advanceLesson(p);
  const newAccessories = grantAccessories(p);
  const newCompanions = grantCompanions(p);
  const growth = fewKeys ? null : grow(p, r.seconds, r.accuracy, typedShare);
  return { ...r, stars, newKeys, newAccessories, newCompanions, worldDone, trend: speedTrend(p), growth, fewKeys, badge };
}

/** Current speed vs. a week ago (only positive framing is shown). */
export function speedTrend(p: Profile): number | null {
  const s = p.stats.sessions;
  if (s.length < 2) return null;
  const now = s[s.length - 1];
  const weekAgo = new Date(now.date);
  weekAgo.setDate(weekAgo.getDate() - 6);
  const old = s.filter((x) => new Date(x.date) <= weekAgo && x.cpm > 0);
  const ref = old.length ? old[old.length - 1] : s[0] !== now && s[0].cpm > 0 ? s[0] : null;
  if (!ref || !now.cpm) return null;
  return now.cpm / ref.cpm;
}


/**
 * The end of staying a while in a level or of the target range: like a practice, the lesson may
 * advance and good play counts toward growth, but the run gives no stars, rewards or level result.
 */
export function completeStay(p: Profile, r: RunStats, typedShare: number): LevelResult {
  const newKeys = advanceLesson(p);
  const growth = grow(p, r.seconds, r.accuracy, typedShare);
  return { ...r, stars: 0, newKeys, newAccessories: [], newCompanions: [], worldDone: null, trend: speedTrend(p), growth, fewKeys: false, badge: null };
}

/**
 * The end of a placement check: every key it passed is unlocked in lesson order, also after a failed
 * one (and counts as introduced, the student typed it), the keys it reached are kept as the most of all checks, and the automatic
 * difficulty may rise to the check's reaction. Nothing is marked done and nothing is ever taken
 * away; a failed touch-typing signal changes nothing. The presses were recorded like any run's.
 */
export function completePlacement(p: Profile, check: PlacementCheck, r: RunStats): LevelResult {
  const keys = check.keys;
  const unlocked = p.progress.unlockedKeys;
  const newKeys = keys.filter((k) => !unlocked.includes(k));
  unlocked.push(...newKeys);
  for (const k of keys) if (!p.progress.introducedKeys.includes(k)) p.progress.introducedKeys.push(k);
  p.progress.placementKeys = Math.max(p.progress.placementKeys, keys.length);
  const s = p.settings;
  if (keys.length && s.autoDifficulty) s.difficulty = placementDifficulty(s.difficulty, placementReaction(check.presses), AUTO_DIFFICULTY_MAX);
  return { ...r, stars: 0, newKeys, newAccessories: [], newCompanions: [], worldDone: null, trend: speedTrend(p), growth: null, fewKeys: false, badge: null };
}
