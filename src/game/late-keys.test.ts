import { describe, expect, it, vi } from 'vitest';
import { Rng } from '../engine/rng';
import { LATE_MS, LateKeys } from './late-keys';
import type { LevelRuntime } from './runtime';
import { TypingCore, type Target } from './typing';

vi.mock('../app/app', async () => {
  const { newProfile } = await import('../storage/store');
  const { LAYOUTS } = await import('../keyboard/layouts');
  const p = newProfile('Test', 'sk');
  return { app: { profile: p, words: { sk: [], en: [] } }, pickLine: () => '', profileLayout: (x: typeof p) => LAYOUTS[x.layout] };
});

const { CopyRow } = await import('./modes/kit/copy-row');
const { SpellRibbonMode } = await import('./modes/egg-spell');
const { JunkpileMode } = await import('./modes/junkyard-wake');
const { WindMode } = await import('./modes/egg');

/** A level runtime with what these modes ask of it; every other call does nothing. */
function fakeRuntime(words: string[]): LevelRuntime {
  let next = 0;
  const word = () => words[next++ % words.length];
  const base: Record<string, unknown> = {
    core: new TypingCore(), def: { world: 0, kind: 'wind', index: 0, count: 6 }, vw: 1366, count: 6, minLeft: 0, noPressure: false, reduceMotion: true,
    rng: new Rng(3), particles: { emit: () => {} }, tweens: { add: () => {} }, stage: { scale: 1 },
    word, share: () => 0, travelTime: () => 8, maxActive: 2, spawnGap: 2, idleFor: 0,
  };
  return new Proxy(base, { get: (o, k) => (k in o ? o[k as string] : () => {}), set: (o, k, v) => ((o[k as string] = v), true) }) as unknown as LevelRuntime;
}

interface Driven {
  onWrong(tg: Target | null): unknown;
  onDone(tg: Target): unknown;
}

/** The runtime's way with a key; returns the slips counted. */
function typist(L: LevelRuntime, mode: Driven) {
  const late = new LateKeys();
  let errors = 0;
  return {
    press(ch: string, at: number): void {
      if (late.drops(ch, at, L.core)) return;
      const res = L.core.type(ch);
      if (res.kind === 'done') mode.onDone(res.target);
      if (res.kind !== 'wrong') return;
      errors++;
      const typed = res.target?.typed ?? 0;
      mode.onWrong(res.target);
      if (res.target) late.taken(res.target, typed, at);
    },
    get errors() {
      return errors;
    },
  };
}

/** Types `head` of the word, slips, and two late letters follow at 250 ms. */
function slipWithLate(L: LevelRuntime, mode: Driven, head: number): { errors: number; target: Target } {
  const tg = L.core.focus()!, word = tg.word, child = typist(L, mode);
  for (const ch of word.slice(0, head)) child.press(ch, 0);
  child.press('~', 0);
  child.press(word[head + 1], 250);
  child.press(word[head + 2], 500);
  return { errors: child.errors, target: tg };
}

describe('late letters after a slip', () => {
  const taken = (word: string, typed: number) => {
    const core = new TypingCore(), late = new LateKeys(), tg = core.add(word);
    core.release(tg, false);
    late.taken(tg, typed, 0);
    return { core, late };
  };

  it('drops the rest of the old word, the expected letter too, in order', () => {
    const { core, late } = taken('abcd', 1);
    expect(['b', 'c', 'd'].map((ch) => late.drops(ch, 100, core))).toEqual([true, true, true]);
    expect(late.drops('a', 100, core)).toBe(false);
  });

  it('allows the expected letter to be the one left out', () => {
    const { core, late } = taken('abcd', 1);
    expect(late.drops('c', 100, core)).toBe(true);
    expect(late.drops('d', 100, core)).toBe(true);
  });

  it('ends with the time, a key that fits neither, or a key the new target takes', () => {
    const slow = taken('abcd', 1);
    expect(slow.late.drops('b', LATE_MS + 1, slow.core)).toBe(false);
    const other = taken('abcd', 1);
    expect(other.late.drops('x', 100, other.core)).toBe(false);
    expect(other.late.drops('b', 100, other.core)).toBe(false);
    const fits = taken('abcd', 1);
    fits.core.add('bee');
    expect(fits.late.drops('b', 100, fits.core)).toBe(false);
    expect(fits.late.drops('c', 100, fits.core)).toBe(false);
  });

  it('starts only when the word was taken or restarted', () => {
    const core = new TypingCore(), late = new LateKeys(), tg = core.add('abcd');
    core.type('a');
    late.taken(tg, 1, 0);
    expect(late.drops('b', 100, core)).toBe(false);
  });
});

describe('a slip and two late letters in the real modes', () => {
  it('copy row: one word lost, one penalty', () => {
    const L = fakeRuntime(['rosa', 'mama', 'les', 'dom']), row = new CopyRow(L);
    row.fill();
    const { errors } = slipWithLate(L, { onWrong: (t) => row.onWrong(t), onDone: (t) => row.onDone(t) }, 1);
    expect([errors, row.resolved, row.rowSlips, L.count]).toEqual([1, 1, 1, 8]);
  });

  for (const [name, Mode] of [['spell ribbon', SpellRibbonMode], ['beeping pile', JunkpileMode]] as const) {
    it(`${name}: the word starts again once`, () => {
      const L = fakeRuntime(['rosa', 'les', 'dom', 'byt']), mode = new Mode(L) as unknown as Driven & { target(): void; ribbon: { words: unknown[] } };
      mode.target();
      const before = mode.ribbon.words.length;
      const { errors, target } = slipWithLate(L, mode, 1);
      expect(errors).toBe(1);
      expect(mode.ribbon.words.length).toBe(before + 1);
      expect(L.core.focus()).toMatchObject({ word: target.word, typed: 0 });
    });
  }

  it('wind: the gust grows stronger and does not rush', () => {
    const L = fakeRuntime(['rosa']), mode = new WindMode(L);
    for (let i = 0; i < 40; i++) mode.update(0.1);
    const { errors, target } = slipWithLate(L, mode, 1);
    expect(errors).toBe(1);
    expect([target.data.strong, target.data.rush]).toEqual([true, false]);
  });
});
