import { describe, expect, it } from 'vitest';
import { Narrator } from './narrator';

function narrator() {
  const shown: (string | null)[] = [];
  return { n: new Narrator((text) => shown.push(text)), shown };
}

describe("the narrator's lines", () => {
  it('a story line replaces talk at once; talk replaces nothing', () => {
    const { n, shown } = narrator();
    n.say('cheer', 1, 'talk');
    n.say('other cheer', 1, 'talk');
    n.say('the hint', 5, 'story');
    n.say('cheer', 1, 'talk');
    expect(shown).toEqual(['cheer', 'the hint']);
  });

  it('a story line waits for the one being read, only the newest waits', () => {
    const { n, shown } = narrator();
    n.say('first', 4, 'story');
    n.say('second', 4, 'story');
    n.say('third', 6, 'closing');
    expect(n.closingLeft).toBe(10);
    n.tick(3.9);
    expect(shown).toEqual(['first']);
    n.tick(0.2);
    expect(shown).toEqual(['first', 'third']);
    n.tick(6);
    expect(shown).toEqual(['first', 'third', null]);
    expect(n.speaking).toBe(false);
    expect(n.closingLeft).toBe(0);
  });

  it('a line stays its reading time, and the one up is not queued again', () => {
    const { n, shown } = narrator();
    const long = 'x'.repeat(40);
    n.say(long, 2, 'closing');
    n.say(long, 2, 'closing');
    expect(n.closingLeft).toBeCloseTo(6);
    n.tick(6.1);
    expect(shown).toEqual([long, null]);
  });

  it('only a closing line holds the results', () => {
    const { n } = narrator();
    n.say('the rules', 8, 'story');
    expect(n.closingLeft).toBe(0);
  });

  it('hiding talk leaves a story line up', () => {
    const { n, shown } = narrator();
    n.say('the end', 4, 'story');
    n.hideTalk();
    expect(n.speaking).toBe(true);
    n.hide();
    n.say('cheer', 1, 'talk');
    n.hideTalk();
    expect(shown).toEqual(['the end', null, 'cheer', null]);
  });
});
