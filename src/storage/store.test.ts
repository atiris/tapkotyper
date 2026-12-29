import { describe, expect, it, vi } from 'vitest';
import { LANGS, defaultLayout } from '../i18n/i18n';
import { STORE_KEY, Store, applyImport, readStore, nameSeed, newProfile, nickname, parseImport, planImport } from './store';

class MemStorage {
  map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.get(k) ?? null; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
}

const mem = () => new MemStorage() as unknown as Storage;

describe('Store', () => {
  it('saves and loads profiles', () => {
    const local = mem();
    const s = new Store(local, mem());
    s.add(newProfile('Ema', 'sk'));
    const again = new Store(local, mem());
    expect(again.profiles.map((p) => p.name)).toEqual(['Ema']);
  });

  it('deletes every player at once', () => {
    const local = mem();
    const s = new Store(local, mem());
    s.add(newProfile('Ema', 'sk'));
    s.add(newProfile('Adam', 'sk'));
    s.removeAll();
    expect(new Store(local, mem()).profiles).toHaveLength(0);
  });

  it('keeps the guest only in session storage', () => {
    const local = mem(), session = mem();
    const s = new Store(local, session);
    const g = s.startGuest('en', 'Guest');
    g.progress.levels['w1-1'] = 3;
    s.update(g);
    expect(new Store(local, session).guest?.progress.levels['w1-1']).toBe(3);
    expect(new Store(local, mem()).guest).toBeNull();
    expect(new Store(local, session).profiles).toHaveLength(0);
  });

  it('survives broken data', () => {
    const local = mem();
    local.setItem(STORE_KEY, '{oops');
    expect(new Store(local, mem()).profiles).toEqual([]);
    expect(readStore({ profiles: [{ nope: true }] }).profiles).toEqual([]);
  });

  it('fills missing fields of older profiles', () => {
    const p: any = newProfile('Ema', 'sk');
    delete p.settings.font;
    delete p.progress.rangeFinds;
    const out = readStore({ profiles: [p] }).profiles[0];
    expect(out.settings.font).toBe('lexend');
    expect(out.progress.rangeFinds).toEqual([]);
  });

  it('keeps a parent lock and drops a broken one', () => {
    const lock = { salt: 'ab', hash: 'cd' };
    expect(readStore({ profiles: [], parentLock: lock }).parentLock).toEqual(lock);
    expect('parentLock' in readStore({ profiles: [], parentLock: { salt: 1 } })).toBe(false);
  });
});

describe('damaged players', () => {
  const read = (damage: (p: any) => void) => {
    const p: any = newProfile('Ema', 'sk');
    damage(p);
    return readStore({ profiles: [JSON.parse(JSON.stringify(p))] }).profiles[0];
  };
  const defaults = newProfile('Ema', 'sk');
  const samples: [string, (p: any) => void, (p: ReturnType<typeof read>) => unknown, unknown][] = [
    ['string for the settings', (p) => { p.settings = 'x'; }, (p) => p.settings, defaults.settings],
    ['null progress', (p) => { p.progress = null; }, (p) => p.progress.rewards, []],
    ['null list', (p) => { p.progress.rewards = null; }, (p) => p.progress.rewards, []],
    ['array for a record', (p) => { p.progress.levels = [3]; }, (p) => p.progress.levels, {}],
    ['number for a string', (p) => { p.companion.name = 5; }, (p) => p.companion.name, 'Ema'],
    ['unknown companion kind', (p) => { p.companion.kind = 'dragon'; }, (p) => p.companion.kind, 'fox'],
    ['unknown font', (p) => { p.settings.font = 'comic'; }, (p) => p.settings.font, 'lexend'],
    ['one-number word length', (p) => { p.settings.wordLen = [3]; }, (p) => p.settings.wordLen, [2, 6]],
    ['bad list entry', (p) => { p.progress.unlockedKeys = ['f', 7, 'j']; }, (p) => p.progress.unlockedKeys, ['f', 'j']],
    ['bad record value', (p) => { p.progress.levels = { a: 2, b: 'x' }; }, (p) => p.progress.levels, { a: 2 }],
    ['bad session entry', (p) => { p.stats.sessions = [null, { seconds: 5 }, { date: '2026-01-02', cpm: 'x' }]; }, (p) => p.stats.sessions, [{ date: '2026-01-02', seconds: 0, chars: 0, errors: 0, cpm: 0 }]],
    ['bad key statistics', (p) => { p.stats.keys = { f: 'x', j: { presses: 2, recent: null, days: [{}] } }; }, (p) => p.stats.keys, { j: { presses: 2, errors: 0, recent: [], recentWrong: [], days: [] } }],
    ['bad task', (p) => { p.tasks = [{ title: 'no id' }, 4]; }, (p) => p.tasks, []],
    ['bad surprise', (p) => { p.surprises = [{ id: 'a' }]; }, (p) => p.surprises, []],
    ['a string for a list', (p) => { p.customMessages = 'hi'; }, (p) => p.customMessages, []],
  ];
  it.each(samples)('%s', (_, damage, pick, expected) => {
    expect(pick(read(damage))).toEqual(expected);
  });

  it('keeps a new and a well used player unchanged', () => {
    const p = newProfile('Ema', 'sk');
    expect(readStore({ profiles: [p] }).profiles[0]).toEqual(p);
    p.companion.accessories = ['cap'];
    p.companion.randomSlots = ['head'];
    p.customMessages = ['hi'];
    p.surprises = [{ id: 's', q: 'q', a: 'a', trigger: 'minutes', n: 5, level: 'w1-1', announce: true, worlds: [0], showDays: 'forever', repeat: true, createdAt: 1, progressFrom: 2, doneAt: '2026-01-01', lastShownAt: '2026-01-02' }];
    p.tasks = [{ id: 't', title: 'T', group: '5.A', game: 'copy', words: ['a'], text: 'a b', limit: 'both', minutes: 3, dictionary: false, knownOnly: false, world: 'random', finished: 2, best: { seconds: 1, chars: 2, errors: 0, cpm: 3, doneAt: '2026-01-01', try: 2 } }];
    p.settings.manualKeys = ['f'];
    p.settings.ownWords = ['pes'];
    p.settings.wordLang = 'own:abc';
    Object.assign(p.progress, {
      introducedKeys: ['f'], levels: { 'w1-1': 3 }, worldsDone: [0], rewards: ['acc:cap'], lastTips: ['a'], scenesSeen: ['key-tab'],
      beardAt: 5, rangeFinds: ['egg'], rangeRecordAt: 6, parrots: [0], parrotsWon: [0], parrotWonAt: '2026-01-01', parrotCheckedAt: '2026-01-02',
      parrotFlown: [1], rhythm: { 0: { rhythm: null, top: 90 } }, rhythmTempo: 80, rhythmWon: [0], rhythmNoteList: [{ world: 0, n: 1 }],
      rhythmNotesAt: '2026-01-03', appTips: { seen: ['a'], lastAt: 7 },
    });
    p.stats.keys = { f: { presses: 2, errors: 1, recent: [300, 0], recentWrong: ['j'], days: [{ date: '2026-01-01', presses: 2, errors: 1, rtSum: 300, rtCount: 1 }] } };
    p.stats.sessions = [{ date: '2026-01-01', seconds: 9, chars: 4, errors: 1, cpm: 40, rhythm: null, rhythmChars: 0 }];
    expect(readStore({ profiles: [JSON.parse(JSON.stringify(p))] }).profiles[0]).toEqual(p);
  });

  it('keeps a copy of stored text that does not parse', () => {
    const local = mem();
    local.setItem(STORE_KEY, '{oops');
    const s = new Store(local, mem());
    s.add(newProfile('Ema', 'sk'));
    expect(local.getItem(`${STORE_KEY}.broken`)).toBe('{oops');
    s.removeAll();
    expect(local.getItem(`${STORE_KEY}.broken`)).toBeNull();
  });
});

describe('nickname and seed', () => {
  it('makes the nickname from the name when none is given', () => {
    const p = newProfile('Ema', 'sk');
    expect(nickname(p)).toBe('Ema');
    expect(nickname(newProfile('Ema', 'sk', undefined, 'cat', ' Líška '))).toBe('Líška');
  });

  it('creates a player with a nickname and no name', () => {
    const p = newProfile('  ', 'en', undefined, 'cat', 'Bolt');
    expect(p.name).toBe('');
    expect(nickname(p)).toBe('Bolt');
    expect(p.seed).toBe(nameSeed('Bolt'));
    expect(p.settings.wordLang).toBe('en');
    expect(p.settings.ownWordLang).toBe('en');
    expect(p.settings.keyFont).toBe(true);
  });

  it('hashes the normalized name and keeps the seed on rename', () => {
    expect(nameSeed(' EMA ')).toBe(nameSeed('ema'));
    expect(nameSeed('Ema')).not.toBe(nameSeed('Jano'));
    expect(nameSeed('Ema')).toBe(nameSeed('Ema'.normalize('NFD')));
    const p = newProfile('Ema', 'sk');
    expect(p.seed).toBe(nameSeed('Ema'));
    p.name = 'Emka';
    expect(readStore({ profiles: [p] }).profiles[0].seed).toBe(nameSeed('Ema'));
  });

});

describe('export and import', () => {
  it('round-trips and asks before replacing', () => {
    const a = new Store(mem(), mem());
    const p = a.add(newProfile('Ema', 'sk'));
    const json = a.exportJson();
    const b = new Store(mem(), mem());
    const plan = planImport(b, parseImport(json));
    expect(plan.conflicts).toHaveLength(0);
    applyImport(b, plan, false);
    expect(b.profiles[0].id).toBe(p.id);
    expect(b.profiles[0].seed).toBe(p.seed);
    const again = planImport(b, parseImport(json));
    expect(again.conflicts).toHaveLength(1);
    applyImport(b, again, false);
    expect(b.profiles).toHaveLength(2);
    expect(b.profiles[1].id).not.toBe(p.id);
  });

  it('rejects files that are not TapkoTyper exports', () => {
    expect(() => parseImport('nope')).toThrow('import.errorJson');
    expect(() => parseImport('{"hello":1}')).toThrow('import.errorShape');
  });

  it('never imports the guest or super ids, nor an unknown layout', () => {
    const guest = { ...newProfile('Ema', 'sk'), id: 'guest', layout: 'dvorak' };
    const superP = { ...newProfile('Bo', 'en'), id: 'super' };
    const [a, b] = parseImport(JSON.stringify({ app: 'tapkotyper', profiles: [guest, superP] }));
    expect(a.id).not.toBe('guest');
    expect(b.id).not.toBe('super');
    expect(a.layout).toBe('sk-qwertz');
  });
});

describe('stored data', () => {
  it('keeps when the password was removed, and only as a number', () => {
    expect(readStore({ profiles: [], theme: 'light', lockRemovedAt: 5 }).lockRemovedAt).toBe(5);
    expect('lockRemovedAt' in readStore({ profiles: [], theme: 'light', lockRemovedAt: 'x' })).toBe(false);
  });

  it('gives a profile without a known language the browser language and its keyboard', () => {
    const stored = (language: unknown) => readStore({ profiles: [{ id: 'a', name: 'A', progress: {}, settings: {}, language }], theme: 'light' }).profiles[0];
    for (const language of [undefined, 'xx']) {
      const p = stored(language);
      expect(LANGS).toContain(p.language);
      expect(p.layout).toBe(defaultLayout(p.language));
    }
    expect(stored('sk').layout).toBe('sk-qwertz');
  });
});

describe('without a working storage', () => {
  it('keeps the players in memory where reading the browser storage throws', () => {
    // Node 24 has no localStorage to spy on, so the test brings its own.
    vi.stubGlobal('localStorage', undefined);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('denied', 'SecurityError'); } });
    const s = new Store(undefined, undefined);
    s.add(newProfile('Ema', 'sk'));
    expect(s.profiles).toHaveLength(1);
    expect(s.kept).toBe(false);
    vi.unstubAllGlobals();
  });

  it('says so after a save that does not fit, until one does', () => {
    const local = mem();
    const s = new Store(local, mem());
    let told = 0;
    s.onUnkept = () => told++;
    const full = vi.spyOn(local, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(s.save()).toBe(false);
    expect([s.kept, told]).toEqual([false, 1]);
    full.mockRestore();
    expect(s.save()).toBe(true);
    expect(s.kept).toBe(true);
  });
});
