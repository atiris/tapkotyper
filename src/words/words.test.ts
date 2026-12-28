import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LAYOUTS, LAYOUT_IDS } from '../keyboard/layouts';
import { advanceLesson, isLetterKey, lessonGroups, lessonOrder, newestGroup, shiftKeyOf } from '../learning/lessons';
import { type LayoutId, emptyKeyStat } from '../storage/schema';
import { newProfile } from '../storage/store';
import { WordSource, filterWords, loadWords, heardSafe, isBlocked, parseOwnWords, textPhrases, typableText, untypableWords } from './words';

/** A dictionary big enough that no word's uses are limited: consonant, vowel, consonant. */
const BIG = [...'dksltnhr'].flatMap((a) => [...'aeiou'].flatMap((v) => [...'dkstn'].map((b) => a + v + b)));
const WORDS = ['sad', 'lak', 'las', 'les', 'kde', 'ide', 'šaty', 'ruka', 'noha', 'dom', 'kôň', 'ja', 'aha', 'jeseň', 'slnko', 'Ema', 'Jano', 'Ola'];

describe('word filter', () => {
  it('gives one chunk per target when one word is asked, even with the space known', () => {
    const src = new WordSource(WORDS, { keys: ['f', 'j', ' '], len: [2, 6], noDiacritics: false, seed: 9, focus: [' '] });
    for (let i = 0; i < 40; i++) expect(src.next(new Set(), undefined, 1)).not.toContain(' ');
  });

  it('trains a new space between two letters, as the poppies ask', () => {
    const src = new WordSource(WORDS, { keys: ['f', 'j', ' '], len: [2, 6], noDiacritics: false, seed: 9, focus: ['f', 'j', ' '] });
    for (let i = 0; i < 40; i++) expect(src.next(new Set(), 1, 2)).toMatch(/^[fj] [fj]$/);
  });

  it('keeps only words made of allowed keys and in the length range', () => {
    expect(filterWords(WORDS, new Set([...'asdfjkl']), [2, 5])).toEqual(['sad', 'lak', 'las', 'ja']);
  });
});

describe('WordSource', () => {
  it('uses letter drills for tiny key sets', () => {
    const src = new WordSource(WORDS, { keys: ['f', 'j'], len: [2, 6], noDiacritics: false, seed: 1 });
    for (let i = 0; i < 50; i++) expect(src.next()).toMatch(/^[fj]+$/);
  });

  it('dictates single letters until the known letters make enough dictionary words, then only those', () => {
    const few = new WordSource(WORDS, { keys: [...'fjdksla '], len: [2, 6], noDiacritics: false, seed: 5 });
    few.heard = true;
    for (let i = 0; i < 50; i++) expect(few.next(new Set(), undefined, 2)).toMatch(/^[fjdksla]( [fjdksla])?$/);
    const keys = [...'fjdkslaeiruotnhšôň'];
    const many = new WordSource(WORDS, { keys, len: [2, 6], noDiacritics: false, seed: 6 });
    many.heard = true;
    const known = filterWords(WORDS, new Set(keys), [2, 6]);
    for (let i = 0; i < 50; i++) expect(known).toContain(many.next());
  });

  it('dictates only own words of the dictionary, never own text, capitals or marks', () => {
    const keys = [...'fjdkslaeiruotnhšôň ,.?'];
    const own = { words: ['Kôň', 'snehuliak', WORDS.find((w) => w.length >= 3 && [...w].every((c) => keys.includes(c)))!], text: 'Kto to je? Ja, Tapko.', share: 1 };
    const src = new WordSource(WORDS, { keys, len: [2, 6], noDiacritics: false, seed: 7, own });
    src.heard = true;
    const known = new Set(WORDS);
    for (let i = 0; i < 80; i++) for (const w of src.next(new Set(), undefined, 3).split(' ')) expect(known.has(w)).toBe(true);
  });

  it('dictates in Slovak only words whose spelling the ear decides, own words too', () => {
    const keys = [...'fjdkslaeiruotnhšôň ž'];
    const own = { words: ['hrad', 'kde', 'ruka'], text: '', share: 0.5 };
    const src = new WordSource([...WORDS, 'hrad', 'nôž', 'roh'], { keys, len: [2, 6], noDiacritics: false, seed: 8, own, lang: 'sk' });
    src.heard = true;
    for (let i = 0; i < 200; i++) for (const w of src.next(new Set(), undefined, 3).split(' ')) expect(heardSafe(w, 'sk'), w).toBe(true);
  });

  it('never uses keys outside the set', () => {
    const keys = [...'fjdksla'];
    const src = new WordSource(WORDS, { keys, len: [2, 5], noDiacritics: false, seed: 2 });
    for (let i = 0; i < 200; i++) expect([...src.next()].every((c) => keys.includes(c))).toBe(true);
  });

  it('respects the length range', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruotnhô'], len: [3, 4], noDiacritics: false, seed: 3 });
    for (let i = 0; i < 200; i++) {
      const w = src.next();
      expect(w.length).toBeGreaterThanOrEqual(1);
      expect(w.length).toBeLessThanOrEqual(4);
    }
  });

  it('drops diacritics when asked', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruotnhôšň'], len: [2, 6], noDiacritics: true, seed: 4 });
    for (let i = 0; i < 200; i++) expect(src.next()).not.toMatch(/[ôšň]/);
  });

  it('makes pronounceable pseudo-words when few real words match', () => {
    const src = new WordSource([], { keys: [...'fjdkslae'], len: [3, 5], noDiacritics: false, seed: 5 });
    const w = src.next();
    expect(w).toMatch(/^[fjdkslae]+$/);
  });

  it('takes only dictionary words once the known letters make enough of them; key drills mix in made-up ones', () => {
    const keys = [...'dkslaeiruotnh'];
    const real = new WordSource(BIG, { keys, len: [2, 6], noDiacritics: false, seed: 7 });
    expect(Array.from({ length: 300 }, () => real.next()).every((w) => BIG.includes(w))).toBe(true);
    const drill = new WordSource(BIG, { keys, len: [2, 6], noDiacritics: false, seed: 7, pseudo: true });
    expect(Array.from({ length: 300 }, () => drill.next()).some((w) => !BIG.includes(w))).toBe(true);
  });

  it('brings a known letter no dictionary word holds in made-up words now and then', () => {
    const src = new WordSource(BIG, { keys: [...'dkslaeiuotnhô'], len: [2, 6], noDiacritics: false, seed: 3 });
    const words = Array.from({ length: 300 }, () => src.next());
    const stray = words.filter((w) => w.includes('ô'));
    expect(stray.length).toBeGreaterThan(20);
    expect(stray.length).toBeLessThan(120);
    expect(words.filter((w) => !w.includes('ô')).every((w) => BIG.includes(w))).toBe(true);
  });

  it('gives a word of a small dictionary at most twice, then made-up words', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruotnh'], len: [2, 6], noDiacritics: false, seed: 11 });
    const seen = new Map<string, number>();
    for (const w of Array.from({ length: 60 }, () => src.next())) seen.set(w, (seen.get(w) ?? 0) + 1);
    // Made-up words alternate consonants and vowels, so they never make these two.
    expect(['kde', 'slnko'].every((w) => (seen.get(w) ?? 0) <= 2)).toBe(true);
    expect([...seen.keys()].some((w) => !WORDS.includes(w))).toBe(true);
  });

  it('avoids first letters already on screen when it can', () => {
    const src = new WordSource(BIG, { keys: [...'fjdkslaeiruotnh'], len: [2, 6], noDiacritics: false, seed: 6 });
    let clashes = 0;
    for (let i = 0; i < 100; i++) if (src.next(new Set(['s', 'l']))[0].match(/[sl]/)) clashes++;
    expect(clashes).toBeLessThan(5);
  });

  it('drops capitals and punctuation from pseudo-word letters', () => {
    const src = new WordSource([], { keys: [...'fjdkslae', '.', ',', 'ShiftL'], len: [3, 5], noDiacritics: false, seed: 8 });
    for (let i = 0; i < 100; i++) expect(src.next()).toMatch(/^[fjdkslae]+$/);
  });
});

const SK = LAYOUTS['sk-qwertz'];
const KNOWN = [...'fjdkslaôgheiruotnh', ' ', '.', ','];
const sample = (src: WordSource, n: number, words: number) => Array.from({ length: n }, () => src.next(new Set(), undefined, words));
const wordCount = (s: string) => s.split(/[ -]/).length;

describe('phrases', () => {
  it('make sentences of the asked number of words, never digit groups', () => {
    const src = new WordSource(WORDS, { keys: [...KNOWN, '1', '2'], len: [2, 6], noDiacritics: false, seed: 12 });
    const counts = Array.from({ length: 100 }, () => src.next(new Set(), undefined, 6, 3).split(' ').length);
    expect(Math.min(...counts)).toBe(3);
    expect(Math.max(...counts)).toBe(6);
  });

  it('stay single words until space is known', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruotnh'], len: [2, 6], noDiacritics: false, seed: 9 });
    for (const w of sample(src, 200, 4)) expect(w).not.toMatch(/[ .,]/);
  });

  it('start with chunk pairs on the first keys', () => {
    const src = new WordSource(WORDS, { keys: ['f', 'j', ' '], len: [2, 6], noDiacritics: false, focus: ['f', 'j', ' '], seed: 10 });
    for (const w of sample(src, 100, 2)) expect(w).toMatch(/^[fj]{1,2} [fj]{1,2}$/);
  });

  it('never use a key that is not known', () => {
    const keys = [...KNOWN, 'ShiftL', '?'];
    const src = new WordSource(WORDS, { keys, len: [2, 6], noDiacritics: false, layout: SK, seed: 11 });
    for (const w of [...sample(src, 300, 2), ...sample(src, 300, 4)]) {
      for (const c of w) expect(keys.includes(c) || (c !== c.toLowerCase() && keys.includes(c.toLowerCase()))).toBe(true);
      // Left Shift only: capitals only of right-hand letters.
      expect(w).not.toMatch(/[QWERTASDFGYXCVB]/);
    }
  });

  it('hold at most two words in story targets and two to four in calm modes', () => {
    const src = new WordSource(WORDS, { keys: KNOWN, len: [2, 6], noDiacritics: false, seed: 12 });
    const story = sample(src, 300, 2);
    for (const w of story) expect(wordCount(w)).toBeLessThanOrEqual(2);
    expect(story.some((w) => wordCount(w) === 2)).toBe(true);
    const calm = sample(src, 300, 4).map(wordCount);
    expect(Math.min(...calm)).toBe(2);
    expect(Math.max(...calm)).toBe(4);
  });

  it('end about one phrase in three with a period and put a comma in about one in five', () => {
    const src = new WordSource(WORDS, { keys: KNOWN, len: [2, 6], noDiacritics: false, seed: 13 });
    const calm = sample(src, 2000, 4);
    const period = calm.filter((w) => w.endsWith('.')).length / calm.length;
    const comma = calm.filter((w) => w.includes(', ')).length / calm.length;
    expect(period).toBeGreaterThan(0.27);
    expect(period).toBeLessThan(0.4);
    expect(comma).toBeGreaterThan(0.15);
    expect(comma).toBeLessThan(0.25);
  });

  it('asks a question in about one phrase in eight once ? is known', () => {
    const src = new WordSource(WORDS, { keys: [...KNOWN, '?'], len: [2, 6], noDiacritics: false, seed: 14 });
    const calm = sample(src, 2000, 4);
    const q = calm.filter((w) => w.endsWith('?')).length / calm.length;
    expect(q).toBeGreaterThan(0.09);
    expect(q).toBeLessThan(0.16);
  });

  it('starts about one target in six with a capital, every one once the Shifts are mastered', () => {
    // Only letters the words hold: a stray one's made-up word takes no capital.
    const keys = [...'dkslaeiuotnh .,', 'ShiftL', 'ShiftR'];
    const caps = (mastery: number) => {
      const src = new WordSource(BIG, { keys, len: [2, 6], noDiacritics: false, layout: SK, shiftMastery: { ShiftL: mastery, ShiftR: mastery }, seed: 15 });
      const list = sample(src, 2000, 4);
      for (const w of list) expect(w.slice(1)).toBe(w.slice(1).toLowerCase());
      return list.filter((w) => w[0] !== w[0].toLowerCase()).length / list.length;
    };
    const start = caps(0);
    expect(start).toBeGreaterThan(0.12);
    expect(start).toBeLessThan(0.22);
    expect(caps(1)).toBeGreaterThan(0.95);
  });

  it('uses the dictionary names and the learned Shift while it is new', () => {
    const src = new WordSource(WORDS, { keys: [...'jdkslaôheiruotn .,', 'ShiftL'], len: [2, 6], noDiacritics: false, layout: SK, focus: ['ShiftL'], seed: 16 });
    const list = sample(src, 500, 2);
    const caps = list.filter((w) => w[0] !== w[0].toLowerCase());
    expect(caps.length / list.length).toBeGreaterThan(0.4);
    expect(list.some((w) => w.startsWith('Jano') || w.startsWith('Ola'))).toBe(true);
  });

  it('never gives a name in lower case, only with its capital once the Shift is known', () => {
    const dict = [...BIG, 'Kika'];
    const words = (keys: string[]) => sample(new WordSource(dict, { keys, len: [2, 6], noDiacritics: false, layout: SK, focus: keys.slice(-1), seed: 17 }), 500, 3).join(' ').split(/[ .,]+/);
    expect(words([...KNOWN, 'k']).includes('kika')).toBe(false);
    const shifted = words([...KNOWN, 'ShiftL']);
    expect(shifted.includes('kika')).toBe(false);
    expect(shifted.includes('Kika')).toBe(true);
  });

  it('loads the names with their capital', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ words: ['Kika', 'les'] }) }));
    expect(await loadWords('test')).toEqual(['Kika', 'les']);
    vi.unstubAllGlobals();
  });
});

describe('block list', () => {
  it('blocks rude fragments', () => {
    expect(isBlocked('kokot')).toBe(true);
    expect(isBlocked('lesik')).toBe(false);
  });
});

describe('own words and text', () => {
  const lay = LAYOUTS['sk-qwertz'];

  it('parses words from lines, commas and spaces, each once, as typed', () => {
    expect(parseOwnWords('mama, tata\n  Bratislava  mama;pes')).toEqual(['mama', 'tata', 'Bratislava', 'pes']);
  });

  it('finds words and characters the layout cannot type', () => {
    expect(untypableWords(['mama', 'naïve'], LAYOUTS['us-qwerty'])).toEqual(['naïve']);
    expect(typableText('Ahoj  „mami“!\nAko?', lay)).toEqual({ text: 'Ahoj mami! Ako?', dropped: ['„', '“'] });
  });

  it('cuts text by sentence and comma into pieces of a few words', () => {
    expect(textPhrases('Ahoj, ako sa dnes máš? Ja dobre.', 2)).toEqual(['Ahoj,', 'ako sa', 'dnes máš?', 'Ja dobre.']);
    expect(textPhrases('ja mam velmi rad', 4, 8)).toEqual(['ja mam', 'velmi', 'rad']);
  });

  it('mixes own words in by the share, even with keys not unlocked', () => {
    const keys = [...'fjdkslaeiruo'];
    const src = new WordSource(WORDS, { keys, len: [2, 5], noDiacritics: false, layout: lay, own: { words: ['zebra', 'pes'], text: '', share: 0.8 }, seed: 9 });
    const out = Array.from({ length: 200 }, () => src.next());
    const own = out.filter((w) => w === 'zebra' || w === 'pes').length;
    expect(own).toBeGreaterThan(130);
    expect(own).toBeLessThan(190);
  });

  it('takes own text in reading order', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruo '], len: [2, 5], noDiacritics: false, layout: lay, own: { words: [], text: 'Raz dva. Tri styri.', share: 1 }, seed: 3 });
    expect(Array.from({ length: 5 }, () => src.next(new Set(), undefined, 2))).toEqual(['Raz dva.', 'Tri styri.', 'Raz dva.', 'Tri styri.', 'Raz dva.']);
  });

  it('keeps own words out of objects too small for them', () => {
    const src = new WordSource(WORDS, { keys: [...'fjdkslaeiruo'], len: [2, 5], noDiacritics: false, layout: lay, own: { words: ['zebra'], text: '', share: 1 }, seed: 4 });
    for (let i = 0; i < 50; i++) expect(src.next(new Set(), 3, 1)).not.toBe('zebra');
  });
});

describe('heardSafe', () => {
  it('rejects Slovak words whose spelling the ear cannot decide', () => {
    for (const w of ['dub', 'hrad', 'nôž', 'lev', 'vták', 'kde', 'bili', 'ryba', 'syr', 'vy', 'líška', 'hádž', 'hrádz']) expect(heardSafe(w, 'sk'), w).toBe(false);
  });

  it('keeps Slovak words the ear spells', () => {
    for (const w of ['mama', 'noha', 'sklo', 'stĺp', 'ruka', 'kino', 'tyč', 'tvoj', 'chata', 'medzi']) expect(heardSafe(w, 'sk'), w).toBe(true);
  });

  it('rejects Czech words whose spelling the ear cannot decide', () => {
    for (const w of ['dub', 'hrad', 'lev', 'vtip', 'kde', 'byt', 'mile', 'sýr', 'dům', 'úkol', 'oběd', 'město', 'pěna', 'svět']) expect(heardSafe(w, 'cs'), w).toBe(false);
  });

  it('keeps Czech words the ear spells, ř and r with y included', () => {
    for (const w of ['mama', 'noha', 'sklo', 'ruka', 'kino', 'ryba', 'řeka', 'tři', 'keř', 'chata', 'dělat', 'těla', 'nese']) expect(heardSafe(w, 'cs'), w).toBe(true);
  });

  it('checks only Slovak and Czech', () => {
    expect(heardSafe('dub', 'en')).toBe(true);
    expect(heardSafe('dub')).toBe(true);
  });

  it('leaves enough Slovak words for a dictation as keys come', () => {
    const dict = (JSON.parse(readFileSync('public/words/sk.json', 'utf8')) as { words: string[] }).words.map((w) => w.normalize('NFC').toLowerCase());
    const order = lessonOrder('sk-qwertz').filter((k) => k.length === 1);
    const counts = [10, 20, 30].map((n) => {
      const all = filterWords(dict, new Set(order.slice(0, n)), [2, 8]);
      return { keys: n, words: all.length, heard: all.filter((w) => heardSafe(w, 'sk')).length };
    });
    console.log('Slovak dictation words by keys:', counts);
    expect(counts[2].heard).toBeGreaterThanOrEqual(8);
  });
});

describe('Czech word list', () => {
  const raw = (JSON.parse(readFileSync('public/words/cs.json', 'utf8')) as { words: string[] }).words;
  const dict = raw.map((w) => w.normalize('NFC'));
  const letters = (n: number) => new Set(lessonOrder('cz-qwertz').filter((k) => k.length === 1).slice(0, n));

  it('holds lower-case words and capitalised names, each once, none blocked, all typable on both Czech layouts', () => {
    expect(dict.length).toBeGreaterThan(6000);
    expect(new Set(dict).size).toBe(dict.length);
    expect(dict.filter((w) => w[0] !== w[0].toLowerCase()).length).toBeGreaterThan(60);
    for (const w of dict) {
      expect(w.slice(1), w).toBe(w.slice(1).toLowerCase());
      expect(isBlocked(w), w).toBe(false);
      expect(untypableWords([w], LAYOUTS['cz-qwertz']).concat(untypableWords([w], LAYOUTS['cz-qwerty'])), w).toEqual([]);
    }
  });

  it('gives the first lessons about as many real words as the Slovak list does', () => {
    const sk = (JSON.parse(readFileSync('public/words/sk.json', 'utf8')) as { words: string[] }).words;
    const skLetters = (n: number) => new Set(lessonOrder('sk-qwertz').filter((k) => k.length === 1).slice(0, n));
    for (const n of [9, 11, 13, 16, 19]) {
      expect(filterWords(dict, letters(n), [2, 8]).length, `${n} keys`).toBeGreaterThanOrEqual(0.8 * filterWords(sk, skLetters(n), [2, 8]).length);
    }
  });

  it('leaves enough Czech words for a dictation as keys come', () => {
    const heard = [10, 20, 30].map((n) => filterWords(dict, letters(n), [2, 8]).filter((w) => heardSafe(w, 'cs')).length);
    console.log('Czech dictation words by keys:', heard);
    expect(heard[2]).toBeGreaterThanOrEqual(8);
  });
});

describe('rare letters', () => {
  // A focus on a letter with only a few words would repeat them over and over.
  it.each([
    ['sk', { ŕ: 12, ĺ: 20, x: 25, w: 8 }],
    ['cs', { w: 8, x: 20, ď: 20, ť: 20 }],
  ])('the %s list holds enough words with each', (lang, min) => {
    const words = (JSON.parse(readFileSync(`public/words/${lang}.json`, 'utf8')) as { words: string[] }).words.map((w) => w.normalize('NFC'));
    for (const [letter, n] of Object.entries(min)) {
      expect(words.filter((w) => w === w.toLowerCase() && w.includes(letter)).length, letter).toBeGreaterThanOrEqual(n);
    }
  });
});

describe('the letter or digit being learned comes often', () => {
  const load = (l: string) => (JSON.parse(readFileSync(`public/words/${l}.json`, 'utf8')) as { words: string[] }).words.map((w) => w.normalize('NFC'));
  const lists: [LayoutId, string[]][] = [['sk-qwertz', load('sk')], ['cz-qwertz', load('cs')], ['us-qwerty', load('en')]];
  const RUNS = 10;

  it.each(lists)('%s: at least 8 presses per 20 three-word targets, in at most 60 %% of words, under 1 ms a target', (id, dict) => {
    const keys: string[] = [];
    let spent = 0;
    let made = 0;
    for (const group of lessonGroups(id)) {
      keys.push(...group);
      // Letters no word holds come in made-up words (`strays`).
      for (const key of group.filter((k) => dict.some((w) => w[0] === w[0].toLowerCase() && w.includes(k)) && isLetterKey(k))) {
        let presses = 0;
        let words = 0;
        let holding = 0;
        for (let seed = 1; seed <= RUNS; seed++) {
          const src = new WordSource(dict, { keys: [...keys], focus: group, len: [2, 6], noDiacritics: false, layout: LAYOUTS[id], seed });
          const start = performance.now();
          const targets = Array.from({ length: 20 }, () => src.next(new Set(), undefined, 3).toLowerCase());
          spent += performance.now() - start;
          made += targets.length;
          for (const w of targets.join(' ').split(/[^\p{L}']+/u).filter(Boolean)) {
            words++;
            if (w.includes(key)) holding++;
            presses += [...w].filter((c) => c === key).length;
          }
        }
        expect(presses / RUNS, `presses of ${key}`).toBeGreaterThanOrEqual(8);
        // With fewer words than that the targets are letter patterns and made-up words.
        if (filterWords(dict, new Set(keys), [2, 6]).length >= 40) expect(holding / words, `words with ${key}`).toBeLessThanOrEqual(0.6);
      }
    }
    expect(spent / made).toBeLessThan(1);
  });

  it('gives about half of the targets as digit groups, half of their digits the one in focus', () => {
    const keys = [...'fjdkslaeiruotnh', '1', '2', '3'];
    const run = (focus: string[]) => {
      const src = new WordSource(BIG, { keys, focus, len: [2, 6], noDiacritics: false, seed: 19 });
      const digits = Array.from({ length: 2000 }, () => src.next()).filter((t) => /^\d+$/.test(t));
      const all = digits.join('');
      return { share: digits.length / 2000, three: [...all].filter((c) => c === '3').length / all.length };
    };
    const learning = run(['3']);
    // A little under the 45 %: a short group just given is drawn again.
    expect(learning.share).toBeGreaterThan(0.35);
    expect(learning.share).toBeLessThan(0.5);
    expect(learning.three).toBeGreaterThan(0.45);
    expect(learning.three).toBeLessThan(0.55);
    expect(run([]).share).toBeGreaterThan(0.11);
    expect(run([]).share).toBeLessThan(0.19);
  });

  it('brings a mastered letter no dictionary word holds only rarely, without accents or a capital', () => {
    const keys = [...'dkslaeiuotnhôé', 'ShiftL', 'ShiftR'];
    const stray = (opts: { focus?: string[]; mastered?: string[] }) => {
      const src = new WordSource(BIG, { keys, len: [2, 6], noDiacritics: false, layout: SK, shiftMastery: { ShiftL: 1, ShiftR: 1 }, seed: 20, ...opts });
      const list = Array.from({ length: 1000 }, () => src.next());
      const found = list.filter((w) => /[ôé]/i.test(w));
      for (const w of found) expect(w).toBe(w.toLowerCase());
      return found.length / list.length;
    };
    expect(stray({})).toBeGreaterThan(0.15);
    expect(stray({ mastered: ['ô', 'é'] })).toBeLessThan(0.07);
    expect(stray({ mastered: ['ô', 'é'], focus: ['ô'] })).toBeGreaterThan(0.15);
  });
});

describe('every lesson key comes in the targets', () => {
  const dicts = Object.fromEntries(['sk', 'cs', 'en'].map((l) => [l, (JSON.parse(readFileSync(`public/words/${l}.json`, 'utf8')) as { words: string[] }).words]));
  const dictOf = (id: LayoutId) => dicts[{ sk: 'sk', cz: 'cs', us: 'en' }[id.slice(0, 2) as 'sk' | 'cz' | 'us']];
  const sourceOf = (id: LayoutId, keys: string[], focus: string[]) =>
    new WordSource(dictOf(id), { keys, focus, len: [2, 6], noDiacritics: false, layout: LAYOUTS[id], seed: 18 });
  /** The lesson keys pressed to type a target: a capital is its letter and its Shift. */
  const pressed = (id: LayoutId, target: string) => [...target].flatMap((c) => {
    const shift = shiftKeyOf(LAYOUTS[id], c);
    return shift ? [shift, c.toLowerCase()] : [c];
  });
  const next = (src: WordSource) => src.next(new Set(), undefined, 4);

  it.each(LAYOUT_IDS)('%s: a key in focus is in one of 200 targets', (id) => {
    const order = lessonOrder(id);
    for (const [i, key] of order.entries()) {
      const src = sourceOf(id, order.slice(0, i + 1), [key]);
      expect(Array.from({ length: 200 }, () => next(src)).some((t) => pressed(id, t).includes(key)), key).toBe(true);
    }
  });

  it.each(LAYOUT_IDS)('%s: a perfect typist opens all keys', (id) => {
    const p = newProfile('Ema', 'sk', id);
    const unlocked = p.progress.unlockedKeys;
    for (let round = 0; round < 300 && unlocked.length < lessonOrder(id).length; round++) {
      const src = sourceOf(id, unlocked, newestGroup(p));
      for (let i = 0; i < 100; i++) {
        for (const key of pressed(id, next(src))) (p.stats.keys[key] ??= emptyKeyStat()).recent.push(1);
      }
      advanceLesson(p);
    }
    expect(lessonOrder(id).filter((k) => !unlocked.includes(k))).toEqual([]);
  });
});
