import { describe, expect, it } from 'vitest';
import { Speed, gaugeTop, speedTarget } from './speed';

/** Types `keys` one every `gapMs`, starting `gapMs` after `start`; returns the time of the last press. */
function type(r: Speed, keys: string, gapMs: number, start = 0): number {
  let at = start;
  for (const k of keys) r.press(k, (at += gapMs));
  return at;
}

describe('speed', () => {
  it('a run of one key leaves the speed where the first press put it', () => {
    const r = new Speed(60, 3);
    r.ready(1000);
    expect(r.press('f', 1500).counted).toBe(true);
    const after = r.ema;
    for (const at of [1600, 1700, 1800]) expect(r.press('f', at)).toMatchObject({ repeat: true, counted: false });
    expect(r.ema).toBe(after);
  });

  it('alternating keys count every move between them', () => {
    const r = new Speed(60, 3);
    const counted = [...'jfjf'].map((k, i) => r.press(k, 1000 + i * 500).counted);
    // No start is known, so the first press has nothing to measure from.
    expect(counted).toEqual([false, true, true, true]);
  });

  it('the move after a run of one key is measured from the last press of the run', () => {
    const r = new Speed(60, 3);
    r.ready(0);
    type(r, 'ffff', 300);
    const before = r.ema;
    r.press('j', 1200 + 500);
    expect(r.ema).toBeCloseTo(1 / (0.85 / before + 0.15 * 0.5));
  });

  it('a wrong press neither counts nor breaks the measure from the last correct press', () => {
    const r = new Speed(60, 3);
    r.ready(0);
    r.press('f', 500);
    const wrong = r.press(null, 900);
    expect(wrong).toEqual({ rt: 400, repeat: false, counted: false });
    const right = r.press('j', 1500);
    expect(right.rt).toBe(600);
    expect(right.counted).toBe(true);
  });

  it('opens at the last session speed, at most at 80 % of the gauge', () => {
    expect(new Speed(60, 3).ema).toBe(1);
    expect(new Speed(600, 3).ema).toBeCloseTo(0.8 * speedTarget(3));
    expect(new Speed(0, 3).ema).toBe(1);
  });

  it('sinks fast after 2.5 s without a counted press, down to the floor', () => {
    const r = new Speed(600, 10);
    r.ready(0);
    const start = r.ema;
    r.idle(1, 2000);
    expect(r.ema).toBe(start);
    r.idle(1, 3000);
    expect(r.ema).toBeCloseTo(start - 0.25);
    for (let s = 4; s < 40; s++) r.idle(1, s * 1000);
    expect(r.ema).toBe(0.4);
  });

  it('a steady 1.2 characters per second at difficulty 3 fills about 60 % of the gauge, not the top', () => {
    const r = new Speed(600, 3);
    r.ready(0);
    type(r, 'asdfjkl;'.repeat(10), 1000 / 1.2);
    expect(r.ratio(3)).toBeGreaterThan(0.55);
    expect(r.ratio(3)).toBeLessThan(0.65);
  });

  it('held repeats cannot lift the gauge', () => {
    const r = new Speed(60, 3);
    r.ready(0);
    type(r, 'f'.repeat(50), 120);
    expect(r.ratio(3)).toBeLessThan(0.6);
  });
});

describe('the gauge', () => {
  it('is full a fifth above the usual pace, or at the difficulty speed before any typing', () => {
    expect(gaugeTop(200, 3)).toBeCloseTo((200 / 60) * 1.2);
    expect(gaugeTop(0, 3)).toBe(speedTarget(3));
  });
});

describe('the saved speed', () => {
  const KEYS = 'asdfjkl;'.repeat(8);

  it('is the steady pace, whatever the last keys and the end scene do', () => {
    const r = new Speed(600, 3);
    r.ready(0);
    let at = type(r, KEYS, 60_000 / 83);
    at = type(r, 'asdfjkl;', 200, at);
    const fast = r.average;
    r.idle(10, at + 10_000);
    expect(r.average).toBe(fast);
    const steady = new Speed(600, 3);
    steady.ready(0);
    type(steady, KEYS, 60_000 / 83);
    expect(Math.abs(steady.average - 83)).toBeLessThanOrEqual(2);
  });

  it('is the true mean of bursts, and the gauge does not read above it by much', () => {
    const r = new Speed(60, 3);
    r.ready(0);
    let at = 0;
    for (const [i, k] of [...KEYS].entries()) r.press(k, (at += i % 2 ? 250 : 950));
    expect(Math.abs(r.average - 100)).toBeLessThanOrEqual(2);
    expect(r.cpm).toBeGreaterThan(90);
    expect(r.cpm).toBeLessThan(115);
  });

  it('counts only what the gauge counts, and says nothing under 20 moves', () => {
    const r = new Speed(60, 3);
    r.ready(0);
    const at = type(r, KEYS.slice(0, 20), 500);
    r.press(null, at + 100);
    r.press(KEYS[19], at + 200);
    expect(r.average).toBe(0);
    r.press('g', at + 700);
    expect(r.average).toBe(120);
  });
});
