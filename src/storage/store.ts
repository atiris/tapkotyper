import { defaultLayout, detectLanguage, isLang } from '../i18n/i18n';
import { isOwnRef } from '../i18n/own-langs';
import { LAYOUT_IDS } from '../keyboard/layouts';
import { firstKeys } from '../learning/lessons';
import {
  type CompanionKind,
  type FontChoice,
  type GraphicsChoice,
  type LangRef,
  type LayoutId,
  type OwnMix,
  type ParentLock,
  type Profile,
  type Rollover,
  type Settings,
  type SoundLevel,
  type StoreData,
  type SurpriseTrigger,
  type TaskGame,
  type TaskLimit,
  type TaskSpec,
  type Theme,
  COMPANION_KINDS,
  GUEST_ID,
  SUPER_ID,
  defaultSettings,
  emptyKeyStat,
} from './schema';
import { mergeStore, refill, same } from './merge';
import { askPersist } from './idb';
import { type Check, bool, entry, list, nullable, num, oneOf, record, shape, text } from './check';

export const STORE_KEY = 'tapkotyper:v1';
const GUEST_KEY = 'tapkotyper:guest';
/** Stored text that did not parse, kept aside before a save overwrites it. */
const BROKEN_KEY = `${STORE_KEY}.broken`;

const THEMES: Theme[] = ['system', 'light', 'dark'];

/** FNV-1a 32-bit hash of the normalized name: the same name always deals the same rewards. */
export function nameSeed(name: string): number {
  let h = 0x811c9dc5;
  for (const ch of name.trim().normalize('NFC').toLocaleLowerCase()) {
    for (let i = 0; i < ch.length; i++) h = Math.imul(h ^ ch.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

/** Longest nickname the child can type. */
export const NICK_MAX = 16;

/** The name the game calls the player. */
export function nickname(p: Profile): string {
  return p.companion.name;
}

/** A nickname made from a name, for players created or stored without one. */
function nickFrom(name: string): string {
  return name.trim().slice(0, NICK_MAX).trim() || '?';
}

/** The defaults of a task's fields, for a task stored before a field was there. */
const TASK_DEFAULTS: Omit<TaskSpec, 'id' | 'title'> = { game: 'chase', words: [], text: '', limit: 'time', minutes: 5, dictionary: true, knownOnly: true, world: 'current' };
const MADE_DEFAULT = { madeAt: 0 };

function isRollover(x: any): x is Rollover {
  return !!x && Number.isInteger(x.max) && x.max >= 2 && typeof x.checked === 'string';
}

function emptyStore(): StoreData {
  return { profiles: [], lastProfileId: null, language: null, theme: 'system', teacherTasks: [], notedTasks: [] };
}

/**
 * The stored data, checked: broken parts are dropped and missing fields get their defaults
 * (see `normalizeProfile`). There are no migrations while the game is in alpha.
 */
export function readStore(raw: any): StoreData {
  if (!raw || typeof raw !== 'object') return emptyStore();
  const { version: _, ...data } = raw;
  const store: StoreData = { ...emptyStore(), ...data };
  store.profiles = Array.isArray(store.profiles) ? store.profiles.filter(isProfile).map(normalizeProfile) : [];
  if (langRef(store.language) === undefined) store.language = null;
  if (!isParentLock(store.parentLock)) delete store.parentLock;
  if (typeof store.lockRemovedAt !== 'number' || !Number.isFinite(store.lockRemovedAt)) delete store.lockRemovedAt;
  if (!THEMES.includes(store.theme)) store.theme = 'system';
  if (!isRollover(store.rollover)) delete store.rollover;
  store.teacherTasks = Array.isArray(store.teacherTasks) ? store.teacherTasks.filter((x) => typeof x?.id === 'string').map((x) => ({ ...TASK_DEFAULTS, ...MADE_DEFAULT, ...x })) : [];
  store.notedTasks = Array.isArray(store.notedTasks) ? store.notedTasks.filter((x) => typeof x?.code === 'string' && typeof x.title === 'string' && typeof x.at === 'number') : [];
  return store;
}

const langRef = (v: unknown) => (typeof v === 'string' && (isLang(v) || isOwnRef(v)) ? v : undefined);

// The checks of the fields whose default says too little (see check.ts).
const kind = oneOf<CompanionKind>(Object.fromEntries(COMPANION_KINDS.map((k) => [k, 1])) as Record<CompanionKind, 1>);
const texts = list(text);
const nums = list(num);

const SETTINGS_CHECKS: Record<string, Check> = {
  activeKeysMode: oneOf<Settings['activeKeysMode']>({ auto: 1, manual: 1 }),
  manualKeys: texts,
  wordLen: (v) => (Array.isArray(v) && v.length === 2 && v.every((x) => num(x) !== undefined) ? v : undefined),
  guide: oneOf<Settings['guide']>({ auto: 1, on: 1, off: 1 }),
  fingering: oneOf<Settings['fingering']>({ ergonomic: 1, standard: 1 }),
  hands: oneOf<Settings['hands']>({ on: 1, bold: 1, off: 1 }),
  font: oneOf<FontChoice>({ lexend: 1, atkinson: 1, opendyslexic: 1 }),
  graphics: oneOf<GraphicsChoice>({ auto: 1, full: 1, simple: 1 }),
  theme: oneOf<Theme>({ system: 1, light: 1, dark: 1 }),
  sound: oneOf<SoundLevel>({ normal: 1, quiet: 1, important: 1, off: 1 }),
  ownWords: texts,
  ownMix: oneOf<OwnMix>({ off: 1, some: 1, half: 1, most: 1 }),
  wordLang: langRef,
  ownWordLang: langRef,
};

const PROGRESS_CHECKS: Record<string, Check> = {
  unlockedKeys: texts,
  introducedKeys: texts,
  levels: record(num),
  worldsDone: nums,
  rewards: texts,
  lastTips: texts,
  scenesSeen: texts,
  companionsUnlocked: list(kind),
  beardAt: nullable(num),
  rangeFinds: texts,
  rangeRecordAt: nullable(num),
  parrots: nums,
  parrotsWon: nums,
  parrotWonAt: nullable(text),
  parrotCheckedAt: nullable(text),
  parrotFlown: nums,
  rhythm: record(entry({ rhythm: null, top: 0 }, ['top'], { rhythm: nullable(num) })),
  rhythmTempo: nullable(num),
  rhythmWon: nums,
  rhythmNoteList: list(entry({ world: 0, n: 0 }, ['world', 'n'])),
  rhythmNotesAt: nullable(text),
  appTips: (v) => shape({ seen: [], lastAt: 0 }, v, { seen: texts }),
};

const KEY_STAT = entry(emptyKeyStat(), [], {
  recent: nums,
  recentWrong: texts,
  days: list(entry({ date: '', presses: 0, errors: 0, rtSum: 0, rtCount: 0 }, ['date'])),
});

const SESSION = entry({ date: '', seconds: 0, chars: 0, errors: 0, cpm: 0 }, ['date'], { rhythm: nullable(num), rhythmChars: num });

const TASK = entry({ id: '', title: '', ...TASK_DEFAULTS, finished: 0 }, ['id', 'title'], {
  group: text,
  game: oneOf<TaskGame>({ chase: 1, catch: 1, copy: 1, ribbon: 1, transcribe: 1 }),
  words: texts,
  limit: oneOf<TaskLimit>({ time: 1, text: 1, both: 1 }),
  world: oneOf<TaskSpec['world']>({ current: 1, random: 1 }),
  best: entry({ seconds: 0, chars: 0, errors: 0, cpm: 0, doneAt: '', try: 1 }, ['doneAt']),
});

const SURPRISE = entry({ id: '', q: '', a: '', trigger: '', repeat: false, createdAt: 0 }, ['id', 'q', 'a', 'trigger'], {
  trigger: oneOf<SurpriseTrigger>({ level: 1, minutes: 1, levels: 1, stars: 1 }),
  n: num,
  level: text,
  announce: bool,
  worlds: nums,
  showDays: (v) => (v === 'forever' ? v : num(v)),
  progressFrom: num,
  doneAt: text,
  lastShownAt: text,
});

/**
 * A stored or imported player checked field by field: what is missing or damaged takes its default,
 * a damaged entry of a list or record is dropped.
 */
export function normalizeProfile(p: Profile): Profile {
  const layout = LAYOUT_IDS.includes(p.layout) ? p.layout : undefined;
  const language = langRef(p.language) ?? detectLanguage();
  const avatar = kind(p.avatar) as CompanionKind | undefined;
  const base = newProfile(p.name, language, layout, avatar);
  return shape(base, p, {
    seed: (v) => (num(v) === undefined ? undefined : (v as number) >>> 0),
    avatar: kind,
    language: () => language,
    layout: () => base.layout,
    companion: (v) => shape(base.companion, v, {
      name: (n) => text(n)?.trim() || undefined,
      kind,
      accessories: texts,
      randomSlots: texts,
    }),
    customMessages: texts,
    surprises: list(SURPRISE),
    tasks: list(TASK),
    settings: (v) => shape(base.settings, v, SETTINGS_CHECKS),
    progress: (v) => shape(base.progress, v, PROGRESS_CHECKS),
    stats: (v) => shape(base.stats, v, { keys: record(KEY_STAT), sessions: list(SESSION) }),
  });
}

function isParentLock(l: any): l is ParentLock {
  return !!l && typeof l === 'object' && typeof l.salt === 'string' && typeof l.hash === 'string';
}

/** Enough of a player to keep: the rest, however damaged, takes defaults (`normalizeProfile`). */
export function isProfile(p: any): p is Profile {
  return !!p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string' &&
    'progress' in p && 'settings' in p;
}

/** A new player; without a nickname the name gives one. */
export function newProfile(name: string, language: LangRef, layout?: LayoutId, kind: CompanionKind = 'fox', nick = ''): Profile {
  const lay: LayoutId = layout ?? defaultLayout(language);
  const start: CompanionKind = COMPANION_KINDS.includes(kind) ? kind : 'fox';
  const real = name.trim();
  const nickname = nick.trim().slice(0, NICK_MAX) || nickFrom(real);
  return {
    id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    name: real,
    seed: nameSeed(real || nickname),
    avatar: start,
    companion: { name: nickname, kind: start, accessories: [], randomKind: false, randomSlots: [] },
    customMessages: [],
    surprises: [],
    tasks: [],
    layout: lay,
    language,
    settings: defaultSettings(language),
    progress: {
      unlockedKeys: firstKeys(lay),
      introducedKeys: [],
      levels: {},
      worldsDone: [],
      rewards: [],
      lastTips: [],
      scenesSeen: [],
      growth: 0,
      growthSeconds: 0,
      companionsUnlocked: [start],
      trainedSeconds: 0,
      levelsFinished: 0,
      starsEarned: 0,
      wardrobeSeconds: 0,
      beardAt: null,
      missionWorld: -1,
      rangeFinds: [],
      magpieDue: '',
      magpieTrained: -1,
      magpieTaken: '',
      rangeRecord: 0,
      rangeRecordAt: null,
      parrots: [],
      parrotsWon: [],
      parrotsEarned: 0,
      parrotBest: 0,
      parrotWonAt: null,
      parrotCheckedAt: null,
      parrotFlown: [],
      parrotPerched: false,
      rhythm: {},
      rhythmTempo: null,
      rhythmWon: [],
      rhythmNoteList: [],
      rhythmNotesAt: null,
      rhythmNotesFaded: 0,
      rhythmNotesTold: 0,
      rhythmClefLost: false,
      appTips: { seen: [], lastAt: 0 },
      placementAsked: false,
      placementKeys: 0,
    },
    stats: { keys: {}, sessions: [] },
    createdAt: Date.now(),
  };
}

/** The browser's storage; undefined where site data is blocked (reading the global then throws). */
function browserStorage(name: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try { return globalThis[name] ?? undefined; } catch { return undefined; }
}

function safeGet(storage: Storage | undefined, key: string): string | null {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}

function safeSet(storage: Storage | undefined, key: string, value: string): boolean {
  if (!storage) return false;
  try { storage.setItem(key, value); return true; } catch { return false; }
}

export class Store {
  data: StoreData;
  guest: Profile | null = null;
  /** The stored text this tab last read or wrote; another text there means another tab saved since. */
  private seen: string | null;
  /** Players another tab removed (id -> as they were then): one changed here afterwards comes back. */
  private gone = new Map<string, string>();
  /** False while the players live in memory only: no storage, or the last save failed. */
  kept: boolean;
  /** Called after a save that failed. */
  onUnkept?: () => void;

  constructor(private local = browserStorage('localStorage'), private session = browserStorage('sessionStorage')) {
    this.kept = !!local;
    this.seen = safeGet(local, STORE_KEY);
    this.data = this.parse(this.seen) ?? emptyStore();
    try {
      const g = JSON.parse(safeGet(session, GUEST_KEY) ?? 'null');
      if (isProfile(g)) this.guest = normalizeProfile(g);
    } catch { this.guest = null; }
  }

  /** The data of a stored text; null, and the text kept aside, when it does not parse. */
  private parse(stored: string | null): StoreData | null {
    try { return readStore(JSON.parse(stored ?? 'null')); } catch { safeSet(this.local, BROKEN_KEY, stored!); return null; }
  }

  /**
   * Takes over what another tab saved since this one last read or wrote, joined with what changed
   * here (`mergeStore`). The players stay the same objects, refilled. True when that changed this tab's data.
   */
  takeOver(): boolean {
    const stored = safeGet(this.local, STORE_KEY);
    if (stored === null || stored === this.seen) return false;
    const theirs = this.parse(stored);
    let changed = false;
    if (theirs) {
      const merged = mergeStore(this.parse(this.seen) ?? emptyStore(), this.data, theirs);
      for (const p of this.data.profiles) if (!merged.profiles.some((x) => x.id === p.id)) this.gone.set(p.id, JSON.stringify(p));
      changed = !same(this.data, merged);
      refill(this.data, merged);
    }
    this.seen = stored;
    return changed;
  }

  save(): boolean {
    if (this.guest) safeSet(this.session, GUEST_KEY, JSON.stringify(this.guest));
    this.takeOver();
    const text = JSON.stringify(this.data);
    this.kept = safeSet(this.local, STORE_KEY, text);
    if (this.kept) this.seen = text;
    else this.onUnkept?.();
    return this.kept;
  }

  get profiles(): Profile[] {
    return this.data.profiles;
  }

  get(id: string): Profile | null {
    if (id === GUEST_ID) return this.guest;
    return this.data.profiles.find((p) => p.id === id) ?? null;
  }

  add(p: Profile): Profile {
    this.data.profiles.push(p);
    this.save();
    askPersist();
    return p;
  }

  update(p: Profile): void {
    if (p.id === GUEST_ID) this.guest = p;
    else {
      const i = this.data.profiles.findIndex((x) => x.id === p.id);
      const gone = this.gone.get(p.id);
      if (i >= 0) this.data.profiles[i] = p;
      else if (gone !== undefined && gone !== JSON.stringify(p)) {
        this.gone.delete(p.id);
        this.data.profiles.push(p);
      }
    }
    this.save();
  }

  remove(id: string): void {
    this.data.profiles = this.data.profiles.filter((p) => p.id !== id);
    if (this.data.lastProfileId === id) this.data.lastProfileId = null;
    this.save();
  }

  /** Every player of this browser goes. */
  removeAll(): void {
    this.takeOver();
    try { this.local?.removeItem(BROKEN_KEY); } catch { /* blocked storage */ }
    this.data.profiles = [];
    this.data.lastProfileId = null;
    this.save();
  }

  /** The guest of this browser session, created with `nick` the first time. */
  startGuest(language: LangRef, nick: string): Profile {
    if (!this.guest) {
      const g = newProfile('', language, undefined, 'fox', nick);
      g.id = GUEST_ID;
      this.guest = g;
    }
    this.save();
    return this.guest;
  }

  /** JSON for the export file: one profile or all of them. */
  exportJson(ids?: string[]): string {
    const profiles = ids ? this.data.profiles.filter((p) => ids.includes(p.id)) : this.data.profiles;
    return JSON.stringify({ app: 'tapkotyper', exportedAt: new Date().toISOString(), profiles }, null, 2);
  }
}

export interface ImportPlan {
  profiles: Profile[];
  /** Profiles whose id already exists here. */
  conflicts: Profile[];
}

/** Validates an export file. Throws an Error with an i18n key as message when it is not valid. */
export function parseImport(text: string): Profile[] {
  let raw: any;
  try { raw = JSON.parse(text); } catch { throw new Error('import.errorJson'); }
  const file = raw?.app === 'tapkotyper' && Array.isArray(raw.profiles) ? raw : isProfile(raw) ? { profiles: [raw] } : null;
  if (!file) throw new Error('import.errorShape');
  const profiles = readStore({ profiles: file.profiles }).profiles;
  if (!profiles.length) throw new Error('import.errorShape');
  // The guest's and the super player's ids belong to this browser's own players, never to a file.
  return profiles.map((p) => (p.id === GUEST_ID || p.id === SUPER_ID ? { ...p, id: newProfile(p.name, p.language).id } : p));
}

export function planImport(store: Store, profiles: Profile[]): ImportPlan {
  return { profiles, conflicts: profiles.filter((p) => store.data.profiles.some((x) => x.id === p.id)) };
}

/** Applies an import. `replace`: conflicting profiles overwrite; otherwise both are kept. */
export function applyImport(store: Store, plan: ImportPlan, replace: boolean): void {
  for (const p of plan.profiles) {
    const i = store.data.profiles.findIndex((x) => x.id === p.id);
    if (i >= 0 && replace) store.data.profiles[i] = p;
    else if (i >= 0) store.data.profiles.push({ ...p, id: newProfile(p.name, p.language).id });
    else store.data.profiles.push(p);
  }
  store.save();
  askPersist();
}

