import { describe, expect, it } from 'vitest';
import { newProfile } from '../storage/store';
import { emptyKeyStat } from '../storage/schema';
import { ENTER, LAYOUTS, fingerFor } from '../keyboard/layouts';
import { SHIFT_L, STATS_WINDOW, activeKeys, enterAfter, keyMastery, lessonKeyNames, masteredKeyNames, lessonKeysFor, advanceLesson, aimKeys, firstKeys, keysAccuracy, notReadyKeys, isFluent, isReady, keysToIntroduce, lessonOrder, practiceOrder, practiceSteps, punctuationKeys, reactionLimit, shiftKeyOf, stepHolding } from './lessons';
import { agoOf, keyReport, lastTraining, masterySummary, recordPress, weakKeys } from './stats';

describe('lesson order', () => {
  it('starts on the home row with the index fingers', () => {
    expect(firstKeys('sk-qwertz')).toEqual(['f', 'j', ' ']);
    expect(lessonOrder('sk-qwertz').slice(0, 9)).toEqual(['f', 'j', ' ', 'd', 'k', 's', 'l', 'a', 'ô']);
    expect(lessonOrder('us-qwerty').slice(7, 10)).toEqual(['a', 'g', 'h']);
  });

  it('brings punctuation in with the letters and each Shift in the middle', () => {
    const sk = lessonOrder('sk-qwertz');
    const after = (key: string, prev: string) => expect(sk.indexOf(key)).toBe(sk.indexOf(prev) + 1);
    after('.', 'u');
    after(',', 'n');
    after('ShiftL', 'p');
    after('ShiftR', 'z');
    after('?', 'q');
    after('!', 'á');
    expect(sk.indexOf('ShiftR')).toBeLessThan(sk.indexOf('á'));
    expect(sk).not.toContain('Shift');
    const us = lessonOrder('us-qwerty');
    expect(us.indexOf('ShiftR')).toBe(us.indexOf('y') + 1);
    expect(us.indexOf("'")).toBe(us.indexOf(',') + 1);
    expect(us.indexOf('!')).toBeGreaterThan(us.indexOf('1'));
  });

  it('measures a capital on the Shift of the other hand', () => {
    expect(shiftKeyOf(LAYOUTS['sk-qwertz'], 'J')).toBe('ShiftL');
    expect(shiftKeyOf(LAYOUTS['sk-qwertz'], 'A')).toBe('ShiftR');
    expect(shiftKeyOf(LAYOUTS['sk-qwertz'], 'Č')).toBe('ShiftR');
    expect(shiftKeyOf(LAYOUTS['sk-qwertz'], 'j')).toBeNull();
    expect(shiftKeyOf(LAYOUTS['sk-qwertz'], '?')).toBeNull();
  });

  it('walks the Slovak path with the Czech keys, every key typable', () => {
    const cz = lessonOrder('cz-qwertz');
    expect(cz.slice(0, 9)).toEqual(['f', 'j', ' ', 'd', 'k', 's', 'l', 'a', 'ů']);
    expect(lessonOrder('cz-qwerty')).toEqual(cz);
    expect(cz.slice(cz.indexOf('á'))).toEqual([...'á!:íéýžřčšěúďťňó1234567890']);
    expect(enterAfter(LAYOUTS['cz-qwertz'])).toBe('ů');
    for (const id of ['cz-qwertz', 'cz-qwerty'] as const) {
      const keys = lessonOrder(id).filter((k) => k.length === 1);
      expect(new Set(keys).size).toBe(keys.length);
      for (const k of keys) expect(fingerFor(LAYOUTS[id], k), k).not.toBeNull();
    }
    expect(cz).not.toContain(')');
  });

  it('teaches Slovak diacritics but not on the US layout', () => {
    expect(lessonOrder('sk-qwertz')).toContain('ľ');
    expect(lessonOrder('us-qwerty')).not.toContain('ľ');
  });

  it('scales the reaction limit with difficulty', () => {
    expect(reactionLimit(1)).toBe(1600);
    expect(reactionLimit(10)).toBe(800);
  });
});

describe('mastery and unlocking', () => {
  it('is fluent after 40 presses at least 94 % right, however slow', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 39; i++) recordPress(p, 'j', 'j', 2500);
    expect(isFluent(p.stats.keys.j)).toBe(false);
    recordPress(p, 'j', 'j', 2500);
    expect(isFluent(p.stats.keys.j)).toBe(true);
  });

  it('is not fluent with three mistakes in 40', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 40; i++) recordPress(p, 'f', i % 14 === 0 ? 'g' : 'f', 500);
    expect(isFluent(p.stats.keys.f)).toBe(false);
  });

  it('is ready at 89 % of its window, speed aside', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 25; i++) recordPress(p, 'f', i >= 23 ? 'g' : 'f', 3000);
    expect(isReady(p.stats.keys.f)).toBe(true);
    recordPress(p, 'f', 'g', 400);
    expect(isReady(p.stats.keys.f)).toBe(false);
  });

  it('unlocks the next mirrored pair only when both newest keys are ready', () => {
    const p = newProfile('Ema', 'sk');
    expect(advanceLesson(p)).toEqual([]);
    for (let i = 0; i < 25; i++) recordPress(p, 'j', 'j', 400);
    expect(advanceLesson(p)).toEqual([]);
    for (let i = 0; i < 25; i++) recordPress(p, 'f', 'f', 400);
    expect(advanceLesson(p)).toEqual([]);
    // Space is ready after its own 8 presses, a third of a letter's.
    for (let i = 0; i < 7; i++) recordPress(p, ' ', ' ', 400);
    expect(advanceLesson(p)).toEqual([]);
    recordPress(p, ' ', ' ', 400);
    expect(advanceLesson(p)).toEqual(['d', 'k']);
    expect(p.progress.unlockedKeys).toEqual(['f', 'j', ' ', 'd', 'k']);
  });

  it('fills the gaps a keyboard check left one by one, each after the newest keys are ready', () => {
    const p = newProfile('Ema', 'sk');
    const ready = (...keys: string[]) => { for (const k of keys) for (let i = 0; i < 25; i++) recordPress(p, k, k, 400); };
    // The check passed s, l and g but not d, k nor h.
    p.progress.unlockedKeys = ['f', 'j', ' ', 's', 'l', 'g'];
    ready('f', 'j', ' ', 's', 'l');
    expect(notReadyKeys(p)).toEqual(['g']);
    expect(advanceLesson(p)).toEqual([]);
    ready('g');
    expect(advanceLesson(p)).toEqual(['d', 'k']);
    expect(notReadyKeys(p)).toEqual(['d', 'k']);
    expect(advanceLesson(p)).toEqual([]);
    ready('d', 'k');
    expect(advanceLesson(p)).toEqual(['a', 'ô']);
    ready('a', 'ô');
    expect(advanceLesson(p)).toEqual(['h']);
    ready('h');
    expect(advanceLesson(p)).toEqual(['e', 'i']);
  });

  it('never waits for Enter: its presses count in the stats, not in the lesson', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 5; i++) recordPress(p, ENTER, 'k', 400);
    for (const k of ['f', 'j']) for (let i = 0; i < 25; i++) recordPress(p, k, k, 400);
    for (let i = 0; i < 12; i++) recordPress(p, ' ', ' ', 400);
    expect(p.stats.keys[ENTER].errors).toBe(5);
    expect(advanceLesson(p)).toEqual(['d', 'k']);
  });

  it('brings Enter after the home key of the right little finger, pressed by that finger', () => {
    expect(enterAfter(LAYOUTS['sk-qwertz'])).toBe('ô');
    expect(enterAfter(LAYOUTS['us-qwerty'])).toBe("'");
    expect(fingerFor(LAYOUTS['sk-qwertz'], ENTER)).toBe(9);
  });

  it('skips diacritics when the parent turned them off', () => {
    const p = newProfile('Ema', 'sk');
    p.settings.noDiacritics = true;
    p.progress.unlockedKeys = lessonOrder('sk-qwertz').slice(0, lessonOrder('sk-qwertz').indexOf('q') + 1);
    for (let i = 0; i < 40; i++) recordPress(p, 'q', 'q', 400);
    expect(advanceLesson(p)).toEqual(['?']);
    p.progress.unlockedKeys.push('-');
    for (let i = 0; i < 12; i++) recordPress(p, '-', '-', 400);
    expect(advanceLesson(p)).toEqual(['!']);
  });

  it('introduces every unlocked key once, in order', () => {
    const p = newProfile('Ema', 'sk');
    expect(keysToIntroduce(p)).toEqual(['f', 'j', ' ']);
    p.progress.introducedKeys.push('f');
    expect(keysToIntroduce(p)).toEqual(['j', ' ']);
  });
});

describe('statistics', () => {
  it('records the wrong key typed instead and capitals under Shift', () => {
    const p = newProfile('Ema', 'sk');
    recordPress(p, 'f', 'g', 300);
    recordPress(p, 'F', 'F', 300);
    recordPress(p, 'J', 'j', 300);
    expect(p.stats.keys.f.recentWrong).toEqual(['g']);
    expect(p.stats.keys.f.presses).toBe(2);
    expect(p.stats.keys.f.days).toHaveLength(1);
    expect(p.stats.keys.f.days[0]).toMatchObject({ presses: 2, errors: 1, rtCount: 1 });
    expect(p.stats.keys.ShiftR.presses).toBe(1);
    expect(p.stats.keys.ShiftL.errors).toBe(1);
  });

  it('lists the weakest keys first', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 10; i++) {
      recordPress(p, 'f', 'f', 400);
      recordPress(p, 'j', i % 2 ? 'h' : 'j', 400);
    }
    // f has every press right, so it is not a key to practise.
    expect(weakKeys(p, ['f', 'j']).map((r) => r.key)).toEqual(['j']);
  });

  it('counts only the last presses, so old mistakes fade out', () => {
    const p = newProfile('Ema', 'sk');
    for (let i = 0; i < 30; i++) recordPress(p, 'f', 'g', 400);
    for (let i = 0; i < STATS_WINDOW; i++) recordPress(p, 'f', 'f', 400);
    const r = keyReport(p, 'f')!;
    expect(r.accuracy).toBe(1);
    expect(r.presses).toBe(30 + STATS_WINDOW);
    expect(r.confusions).toEqual([{ ch: 'g', n: 30 }]);
  });
});

describe('last training', () => {
  it('gives the date of the last session and the days since', () => {
    const p = newProfile('Ema', 'sk');
    const now = new Date(2026, 9, 21, 9);
    expect(lastTraining(p, now)).toEqual({ date: null, daysAgo: null });
    p.stats.sessions.push(
      { date: '2026-10-10', seconds: 600, chars: 0, errors: 0, cpm: 0 },
      { date: '2026-10-15', seconds: 300, chars: 0, errors: 0, cpm: 0 },
      { date: '2026-10-19', seconds: 150, chars: 0, errors: 0, cpm: 0 },
    );
    expect(lastTraining(p, now)).toEqual({ date: '2026-10-19', daysAgo: 2 });
    p.stats.sessions.push({ date: '2026-10-21', seconds: 0, chars: 0, errors: 0, cpm: 0 });
    expect(lastTraining(p, now).daysAgo).toBe(2);
  });

  it('says how long ago in a child\'s words', () => {
    expect([0, 1, 3, 7, 13, 14, 29, 30, 59, 60, 364, 365].map(agoOf)).toEqual([
      { key: 'agoToday' }, { key: 'agoYesterday' }, { key: 'agoDays', n: 3 }, { key: 'agoLastWeek' }, { key: 'agoLastWeek' },
      { key: 'agoWeeks', n: 2 }, { key: 'agoWeeks', n: 4 }, { key: 'agoLastMonth' }, { key: 'agoLastMonth' },
      { key: 'agoMonths', n: 2 }, { key: 'agoMonths', n: 12 }, { key: 'agoLong' }]);
  });
});

describe('free practice steps', () => {
  const order = lessonOrder('sk-qwertz');
  const steps = practiceSteps(order);

  it('starts with f j and space and adds three keys each step', () => {
    expect(steps[0]).toEqual(['f', 'j', ' ']);
    expect(steps[1]).toEqual(['f', 'j', ' ', 'd', 'k', 's']);
    for (let i = 1; i < steps.length - 1; i++) expect(steps[i].length).toBe(steps[i - 1].length + 3);
    expect(steps[steps.length - 1]).toEqual(order);
    expect(steps.length).toBe(Math.ceil(order.length / 3));
  });

  it('opens on the smallest step holding all active keys', () => {
    expect(stepHolding(steps, ['f', 'j', ' '])).toBe(0);
    expect(stepHolding(steps, ['f', 'j', ' ', 'd'])).toBe(1);
    expect(stepHolding(steps, ['f', 'j', ' ', 'd', 'k', 's', 'l'])).toBe(2);
    expect(stepHolding(steps, ['f', 'j', 'ShiftL'])).toBe(order.indexOf('ShiftL') / 3 | 0);
    // A key outside the order (a parent's manual pick) does not push the slider to the end.
    expect(stepHolding(steps, ['f', 'j', '='])).toBe(0);
  });

  it('leaves diacritics out when they are turned off', () => {
    const p = newProfile('Ema', 'sk', 'sk-qwertz');
    p.settings.noDiacritics = true;
    expect(practiceOrder(p)).not.toContain('á');
    expect(practiceOrder(p)).toContain('a');
  });
});

describe('manual punctuation picking', () => {
  it('offers the shifted Slovak punctuation with its key combination', () => {
    const keys = punctuationKeys(LAYOUTS['sk-qwertz']);
    expect(keys.find((k) => k.key === '?')).toEqual({ key: '?', base: ',', shift: true });
    expect(keys.find((k) => k.key === '!')).toEqual({ key: '!', base: '§', shift: true });
    expect(keys.find((k) => k.key === ':')).toEqual({ key: ':', base: '.', shift: true });
    expect(keys.find((k) => k.key === '.')?.shift).toBe(false);
    expect(keys.some((k) => k.key === "'")).toBe(false);
    expect(punctuationKeys(LAYOUTS['us-qwerty']).some((k) => k.key === "'")).toBe(true);
  });

  it('puts a picked ? into the active keys', () => {
    const p = newProfile('Ema', 'sk');
    p.settings.activeKeysMode = 'manual';
    p.settings.manualKeys = ['f', 'j', '?'];
    expect(activeKeys(p)).toContain('?');
  });
});

describe('mastered key', () => {
  const withRecent = (recent: number[]) => {
    const p = newProfile('T', 'sk');
    p.settings.difficulty = 3;
    p.stats.keys.f = { ...emptyKeyStat(), recent };
    return p;
  };
  const fast = (n: number) => Array(n).fill(600);

  it('needs 100 presses', () => {
    expect(keyMastery(withRecent(fast(99)), 'f')).toBeNull();
    expect(keyMastery(withRecent(fast(100)), 'f')).not.toBeNull();
  });

  it('needs 89 % accuracy of the last 100 presses only', () => {
    expect(keyMastery(withRecent([...fast(88), ...Array(12).fill(0)]), 'f')).toBeNull();
    expect(keyMastery(withRecent([...fast(89), ...Array(11).fill(0)]), 'f')?.accuracy).toBe(0.89);
    expect(keyMastery(withRecent([0, 0, 0, 0, 0, ...fast(100)]), 'f')?.accuracy).toBe(1);
  });

  it('does not ask for speed', () => {
    expect(keyMastery(withRecent(Array(100).fill(reactionLimit(3) + 100)), 'f')).not.toBeNull();
  });

  it('sums up the mastered keys of the layout', () => {
    const p = withRecent(fast(100));
    expect(masterySummary(p)).toMatchObject({ mastered: 1, total: lessonOrder('sk-qwertz').length, cpm: 100 });
    expect(masterySummary(newProfile('U', 'sk'))).toMatchObject({ mastered: 0, cpm: 0 });
  });
});

describe('keys the target range trains', () => {
  const fast = (n: number) => Array(n).fill(600);
  /** Unlocked f j space and d k; f, j, space and d ready, k at 80 %. */
  const holding = () => {
    const p = newProfile('T', 'sk');
    p.settings.difficulty = 3;
    p.progress.unlockedKeys = ['f', 'j', ' ', 'd', 'k'];
    for (const k of ['f', 'j', ' ', 'd']) p.stats.keys[k] = { ...emptyKeyStat(), recent: fast(25) };
    p.stats.keys.k = { ...emptyKeyStat(), recent: [...fast(20), 0, 0, 0, 0, 0] };
    return p;
  };

  it('are the keys of the newest group that are not ready', () => {
    const p = holding();
    expect(notReadyKeys(p)).toEqual(['k']);
    expect(aimKeys(p)).toEqual(['k']);
  });

  it('fall back to the three letters with the lowest recent accuracy', () => {
    const p = holding();
    p.stats.keys.k = { ...emptyKeyStat(), recent: fast(25) };
    p.stats.keys.j = { ...emptyKeyStat(), recent: [...fast(24), 0] };
    p.stats.keys.d = { ...emptyKeyStat(), recent: [...fast(23), 0, 0] };
    expect(notReadyKeys(p)).toEqual([]);
    expect(aimKeys(p)).toEqual(['d', 'j', 'f']);
  });

  it('hold nothing back with the parent\'s own key choice', () => {
    const p = holding();
    p.settings.activeKeysMode = 'manual';
    p.settings.manualKeys = ['f', 'k', 'l'];
    expect(notReadyKeys(p)).toEqual([]);
    expect(aimKeys(p)).toHaveLength(3);
  });

  it('measure the mean recent accuracy', () => {
    expect(keysAccuracy(holding(), ['k', 'f'])).toBeCloseTo(0.9);
    expect(keysAccuracy(holding(), [])).toBe(0);
  });
});

describe('keys by name', () => {
  const sk = LAYOUTS['sk-qwertz'];

  it('names the keys a lesson key is typed with, its own key last', () => {
    expect(lessonKeyNames(sk, 'f')).toEqual(['f0']);
    expect(lessonKeyNames(sk, ' ')).toEqual(['sp']);
    // A digit is the Slovak key with a letter on it, on Shift (the other hand's).
    expect(lessonKeyNames(sk, '7')).toEqual(['ls', '70']);
    expect(lessonKeyNames(sk, 'ý')).toEqual(['70']);
    // A composed letter needs its dead key.
    expect(lessonKeyNames(sk, 'ó')).toEqual(['02', 'o0']);
    expect(lessonKeyNames(sk, SHIFT_L)).toEqual(['ls']);
    expect(lessonKeyNames(LAYOUTS['us-qwerty'], ';')).toEqual(['l1']);
  });

  it('masters the keys of mastered lesson keys, a digit with its Shift', () => {
    const p = newProfile('Ema', 'sk');
    expect([...masteredKeyNames(p)]).toEqual([]);
    for (const k of ['a', '7']) p.stats.keys[k] = { ...emptyKeyStat(), presses: 100, recent: Array(100).fill(500) };
    expect(keyMastery(p, 'a')).not.toBeNull();
    expect([...masteredKeyNames(p)].sort()).toEqual(['70', 'a0', 'ls']);
  });

  it('finds the lesson keys that teach named keys along the practice order', () => {
    const p = newProfile('Ema', 'sk');
    expect(lessonKeysFor(p, ['s0', 'l1', 'ls', '70'])).toEqual(['s', 'ô', SHIFT_L, 'ý']);
    p.settings.noDiacritics = true;
    expect(lessonKeysFor(p, ['l1', '70'])).toEqual(['7']);
  });
});
