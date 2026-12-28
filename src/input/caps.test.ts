import { describe, expect, it } from 'vitest';
import { TypingCore } from '../game/typing';
import { CapsNotice, capsSlip } from './caps';

describe('Caps Lock', () => {
  it('spoils a letter only by its case, and only while on', () => {
    expect(capsSlip('A', true, 'a')).toBe(true);
    expect(capsSlip('Ľ', true, 'ľ')).toBe(true);
    expect(capsSlip('j', true, 'J')).toBe(true);
    expect(capsSlip('A', false, 'a')).toBe(false);
    expect(capsSlip('J', true, 'J')).toBe(false);
    expect(capsSlip('S', true, 'a')).toBe(false);
  });

  it('drops the press: the word does not move and counts no error', () => {
    const core = new TypingCore();
    const t = core.add('ako');
    expect(core.caseSlip('A')).toBe(true);
    expect(core.caseSlip('S')).toBe(false);
    core.type('a');
    expect(core.caseSlip('K')).toBe(true);
    expect([t.typed, t.errors]).toEqual([1, 0]);
  });

  it('is said at the first spoiled press, again after 8 s, and ends once', () => {
    const notice = new CapsNotice();
    expect([notice.due(1000), notice.due(5000), notice.due(9000)]).toEqual([true, false, true]);
    expect([notice.end(), notice.end()]).toEqual([true, false]);
    expect(notice.due(9500)).toBe(true);
  });
});
