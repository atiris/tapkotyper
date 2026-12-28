import { audio } from '../audio/audio';
import { nextLevel } from '../audio/levels';
import { useGraphics } from '../engine/graphics';
import { flyAway } from '../game/parrots';
import { fadeNotesToday } from '../game/rhythm-notes';
import { magpieVisit } from '../game/magpie';
import { expireSecrets } from '../game/rewards';
import { resetFontFamily } from '../gfx/draw';
import { LANGS, askedLanguage, baseLanguage, defaultLayout, hasTexts, setLanguage, t, tList } from '../i18n/i18n';
import { toggleTheme, useTheme } from './theme';
import { LAYOUTS, type Layout } from '../keyboard/layouts';
import { localDate } from '../learning/stats';
import { fingered } from '../keyboard/fingers';
import { Store } from '../storage/store';
import { GUEST_ID, type LangRef, type Profile, SUPER_ID, type SoundLevel, type TaskSpec } from '../storage/schema';
import { loadWordsOf } from '../words/words';
import { closeModals } from '../ui/dom';
import { hideToast, toast } from '../ui/toast';
import { hideTip } from '../ui/tooltip';
import { fast } from './fast';
import { keyboardGated, waitForKeyboard } from './keyboard-gate';
import { type LevelRoute, levelPath, parseLevelPath, routeOpen } from './level-route';

export type ScreenName = 'start' | 'newProfile' | 'map' | 'level' | 'story' | 'parent' | 'wardrobe' | 'teacher' | 'taskImport' | 'moveImport' | 'help' | 'translate' | 'progress' | 'tasks' | 'taskNote';
export type Screen = (root: HTMLElement, params: any) => (() => void) | void;

const screens = new Map<ScreenName, Screen>();
let cleanup: (() => void) | void;
/** The screen shown now and its parameters. */
let shown: { name: ScreenName; params: any } | null = null;
/** Counts the screens opened, so a screen still loading knows when the player has moved on. */
let visits = 0;
/** Screens help never returns to: a level or a story would start over. */
const NO_HELP_RETURN: ScreenName[] = ['level', 'story', 'help'];
/** The settings and the translator opened from them play nothing; the music goes on after them. */
const HUSHED: ScreenName[] = ['parent', 'translate'];
/** Screens before a player is chosen play nothing either: sound starts on the player's map, with the player's level. */
const NO_PLAYER: ScreenName[] = ['start', 'newProfile', 'taskImport', 'moveImport', 'teacher', 'taskNote'];

/** App-wide state. */
export const app = {
  store: new Store(),
  profile: null as Profile | null,
  /** Word lists by language; the chosen player's word languages are loaded (`loadPlayerWords`). */
  words: Object.fromEntries(LANGS.map((l) => [l, [] as string[]])) as Record<LangRef, string[]>,
  /** Active play seconds since the session started (or the last break). */
  sessionSeconds: 0,
  /** A preparation tip was shown in this session. */
  tipShown: false,
  /** Menu music for this visit: the menu track or the extra relaxing one. */
  menuTrack: Math.random() < 0.5 ? 'menu' : 'relaxing',
  breakCount: 0,
  /** Super mode: the star's service menu works for any player until a reload or its end (memory only). */
  superMode: false,
  /** The super player while super mode is on (memory only). */
  superPlayer: null as Profile | null,
  /** A task from a link that waits for the new player being created. */
  pendingTask: null as TaskSpec | null,
  /** A level in the first world went very well: the turtle offers the placement check on the next map. */
  placementOffer: false,
  /** A level ended while the parent asked to offer the keyboard check: the turtle asks on the next map. */
  placementAsk: false,
  /** The screen the help page was opened from, for its Back (memory only, not in the address). */
  helpReturn: null as { name: ScreenName; params: any } | null,
  /** A screen that still asks before it opens (the parent question); going to it again meanwhile is ignored. */
  asking: null as ScreenName | null,
  /** `.tapko` files the system opened TapkoTyper with, for the mentor page to load. */
  openedFiles: [] as File[],
};

/** How long the note that progress is not kept stays: two sentences to read. */
const UNKEPT_MS = 8000;
let toldUnkept = false;

/** Says once a visit that progress is not kept; never during a level, the next screen says it. */
function tellUnkept(): void {
  if (toldUnkept || app.store.kept || !shown || shown.name === 'level') return;
  toldUnkept = true;
  toast(t('common.unsaved'), UNKEPT_MS);
}
app.store.onUnkept = tellUnkept;

/** The play time before a stretch break is used up. */
export function isBreakDue(): boolean {
  return app.sessionSeconds >= fast(app.profile!.settings.sessionMinutes * 60);
}

/** A profile's keyboard layout with its fingering: what the guide, the hands and the cards show. */
export function profileLayout(p: Profile): Layout {
  return fingered(LAYOUTS[p.layout], p.settings.fingering);
}

export function layout(): Layout {
  return app.profile ? profileLayout(app.profile) : LAYOUTS[defaultLayout(baseLanguage())];
}

export function registerScreen(name: ScreenName, s: Screen): void {
  screens.set(name, s);
}

/** Screens with their own address; the others belong to the player's map. */
const ROUTES: Partial<Record<ScreenName, string>> = { wardrobe: 'wardrobe', progress: 'progress', tasks: 'tasks', parent: 'settings', help: 'help', level: 'play', story: 'play' };
const OWN_ROUTE: ScreenName[] = ['map', 'wardrobe', 'progress', 'tasks', 'parent', 'help'];

/** Screens of a link with data in it, by the link's first part. */
const LINKS: Partial<Record<string, ScreenName>> = { task: 'taskImport', move: 'moveImport', result: 'teacher' };

/** Address of a screen, so a player's map can be bookmarked or put on the desktop. */
export function routeOf(name: ScreenName, params: { code?: string; tab?: string; key?: string } & Partial<LevelRoute> = {}): string {
  if (name === 'newProfile') return '#/new';
  if (name === 'translate') return '#/translate';
  if (name === 'taskNote') return '#/note';
  // A result link is read once into the teacher's page; each part, card and page of it has its own address (`tab`, a path).
  if (name === 'teacher') return params.tab ? `#/teacher/${params.tab.split('/').map(encodeURIComponent).join('/')}` : '#/teacher';
  if (name === 'taskImport') return `#/task/${params.code ?? ''}`;
  if (name === 'moveImport') return `#/move/${params.code ?? ''}`;
  const id = app.profile?.id;
  // Help's tab; My progress's tab and the key whose statistics it shows (`keys/f`); the level played (`w6/l3`).
  const tab = ((name === 'help' || name === 'progress') && params.tab
    ? [params.tab, ...(name === 'progress' && params.key ? [params.key] : [])]
    : name === 'level' && params.id ? levelPath({ ...params, id: params.id }) : []).map((s) => `/${encodeURIComponent(s)}`).join('');
  // Help works before a player is chosen too.
  if (name === 'help' && !id) return `#/help${tab}`;
  // The settings without a profile: the device's own, opened from the start page.
  if (name === 'parent' && !id) return '#/settings';
  if (name === 'start' || !id) return '#/';
  const sub = ROUTES[name];
  return `#/p/${encodeURIComponent(id)}${sub ? `/${sub}` : ''}${tab}`;
}

export function parseRoute(hash: string): { name: ScreenName; profileId: string | null; code?: string; tab?: string; key?: string; level?: LevelRoute } {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'new') return { name: 'newProfile', profileId: null };
  if (parts[0] === 'translate') return { name: 'translate', profileId: null };
  if (parts[0] === 'note') return { name: 'taskNote', profileId: null };
  if (parts[0] === 'settings') return { name: 'parent', profileId: null };
  if (parts[0] === 'help') return { name: 'help', profileId: null, tab: parts[1] };
  if (parts[0] === 'teacher') {
    // A student's card had the address `child/<key>` before the three parts.
    if (parts[1] === 'child' && parts[2]) return { name: 'teacher', profileId: null, tab: ['student', ...parts.slice(2)].join('/') };
    return { name: 'teacher', profileId: null, ...(parts[1] && { tab: parts.slice(1).join('/') }) };
  }
  const link = LINKS[parts[0]];
  if (link && parts[1]) return { name: link, profileId: null, code: parts[1] };
  if (parts[0] !== 'p' || !parts[1]) return { name: 'start', profileId: null };
  const level = parts[2] === ROUTES.level ? parseLevelPath(parts.slice(3)) : null;
  if (level) return { name: 'level', profileId: parts[1], level };
  const name = (Object.keys(ROUTES) as ScreenName[]).find((n) => ROUTES[n] === parts[2] && OWN_ROUTE.includes(n)) ?? 'map';
  const tab = (name === 'help' || name === 'progress') && parts[3] ? { tab: parts[3], ...(name === 'progress' && parts[4] ? { key: parts[4] } : {}) } : {};
  return { name, profileId: parts[1], ...tab };
}

/** Opens the screen of an address (on start and on the browser's back and forward). */
export async function openRoute(hash: string): Promise<void> {
  const r = parseRoute(hash);
  const p = r.profileId === SUPER_ID ? app.superPlayer : r.profileId ? app.store.get(r.profileId) : null;
  if (r.profileId && !p) return go('start', {}, false);
  if (p && app.profile?.id !== p.id) await selectProfile(p);
  // A level opens as from the map; a closed one shows the map and why it is closed.
  if (r.level) return p && routeOpen(p, r.level) ? go('level', r.level, false) : go('map', { locked: r.level }, false);
  go(r.name, r.code ? { code: r.code } : r.tab ? { tab: r.tab, key: r.key } : {}, false);
}

/** Screens a touch-only device reaches before a keyboard is connected: the teacher, the translator and noting a task need none. */
const NO_KEYBOARD: ScreenName[] = ['start', 'teacher', 'help', 'translate', 'taskNote'];

/** The number of the screen shown now; a screen that waits compares it before it goes on. */
export function screenVisit(): number {
  return visits;
}

/** The screen shown now; null before the first one. */
export function shownScreen(): ScreenName | null {
  return shown?.name ?? null;
}

export function go(name: ScreenName, params: any = {}, push = true): void {
  if (name === app.asking) return;
  app.asking = null;
  if (!NO_KEYBOARD.includes(name) && keyboardGated()) {
    // A task link continues once the keyboard is there; anything else starts over.
    if (name === 'taskImport') waitForKeyboard(routeOf(name, params));
    name = 'start';
    params = {};
  }
  const route = routeOf(name, params);
  if (route !== location.hash) history[push ? 'pushState' : 'replaceState'](null, '', route);
  const root = document.querySelector<HTMLElement>('#app')!;
  if (name === 'help' && shown?.name !== 'help') app.helpReturn = shown && !NO_HELP_RETURN.includes(shown.name) ? shown : null;
  shown = { name, params };
  visits++;
  audio.hush(HUSHED.includes(name) || NO_PLAYER.includes(name) || !app.profile);
  try { cleanup?.(); } catch (e) { console.error(e); }
  hideTip();
  closeModals();
  root.replaceChildren();
  root.dataset.screen = name;
  document.body.scrollTo(0, 0);
  cleanup = screens.get(name)!(root, params);
  if (name === 'level') hideToast();
  else tellUnkept();
}

export function saveProfile(): void {
  if (app.profile && app.profile.id !== SUPER_ID) app.store.update(app.profile);
}

/** Switches the UI language; the words keep the player's word language. `startPart`: see setLanguage. */
export async function useLanguage(lang: LangRef, startPart = false): Promise<void> {
  if (askedLanguage() !== lang || !hasTexts()) await setLanguage(lang, startPart);
}

/** Loads the word lists of a player's levels and custom exercise. */
export async function loadPlayerWords(p: Profile): Promise<void> {
  for (const lang of new Set([p.settings.wordLang, p.settings.ownWordLang])) app.words[lang] = await loadWordsOf(lang);
}

export async function selectProfile(p: Profile): Promise<void> {
  app.profile = p;
  if (p.id !== GUEST_ID && p.id !== SUPER_ID) {
    app.store.data.lastProfileId = p.id;
    app.store.save();
  }
  // A word list that did not load is asked for again by the level, which says so.
  await Promise.all([useLanguage(p.language), loadPlayerWords(p).catch(() => undefined)]);
  applyProfileLook(p);
  useTheme(p.settings.theme);
  audio.setLevel(p.settings.sound);
  // Parrots and rhythm notes fly away out of sight, and the magpie takes a range thing, when the player becomes active; the map tells it.
  // A secret moustache or beard found a month ago leaves quietly.
  const today = localDate();
  flyAway(p, today);
  fadeNotesToday(p, today);
  magpieVisit(p, today);
  expireSecrets(p);
  saveProfile();
}

/** The quick sound switch (its list and the Rytmus popup): the player keeps the level. */
export function setSound(level: SoundLevel): void {
  audio.setLevel(level);
  if (!app.profile) return;
  app.profile.settings.sound = audio.level;
  saveProfile();
}

/** F4: the next sound level. */
export function cycleSound(): void {
  setSound(nextLevel(audio.level));
}

/** The theme button: the player keeps the look. */
export function toggleLook(): void {
  const look = toggleTheme();
  if (!app.profile) return;
  app.profile.settings.theme = look;
  saveProfile();
}

/** Applies per-profile look and sound: fonts, text size, contrast, motion, volumes. */
export function applyProfileLook(p: Profile | null): void {
  const b = document.body;
  const s = p?.settings;
  b.dataset.font = s?.font ?? 'lexend';
  b.toggleAttribute('data-keyfont', s?.keyFont ?? true);
  b.classList.toggle('large-text', !!s?.largeText);
  b.classList.toggle('high-contrast', !!s?.highContrast);
  b.classList.toggle('reduce-motion', reduceMotion());
  useGraphics(s?.graphics ?? 'auto');
  resetFontFamily();
  audio.setVolumes(s?.sfxVolume ?? 0.7, s?.musicVolume ?? 0.5);
}

export function reduceMotion(): boolean {
  return !!app.profile?.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Text for one random message of a pool, never the same line twice in a row. */
const lastLine = new Map<string, string>();
export function pickLine(pool: string, params: Record<string, string | number> = {}, extra: string[] = []): string {
  const lines = [...tList(pool, params), ...extra];
  if (!lines.length) return '';
  const prev = lastLine.get(pool);
  const choices = lines.length > 1 ? lines.filter((l) => l !== prev) : lines;
  const line = choices[Math.floor(Math.random() * choices.length)];
  lastLine.set(pool, line);
  return line;
}
