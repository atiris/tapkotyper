import type { LayoutId } from '../storage/schema';

/** Finger index: 0-4 left pinky..thumb, 5-9 right thumb..pinky. */
export type Finger = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface KeyDef {
  code: string;
  /** Character without Shift; `dead:acute` style for dead keys. */
  base: string;
  shift: string;
  finger: Finger;
  /** Width in key units (1 = normal key). */
  w?: number;
  /** Free key units before it in its row (the space bar sits where Ctrl, Win and Alt would be). */
  x?: number;
  /** Home key with a bump (F, J). */
  bump?: boolean;
}

/** Keys drawn for the keyboard's real shape that type no character: Tab, Caps Lock, Backspace, the upper part of an L-shaped Enter. */
export const SHAPE_KEYS = new Set(['tab', 'caps', 'backspace', 'enter-top']);

/** A key that types something (not a Shift and not a key drawn only for the shape). */
export const typesChar = (def: KeyDef): boolean => def.base !== 'shift' && !SHAPE_KEYS.has(def.base);

/** One press on the way to a character. */
export interface KeyStep {
  code: string;
  shift: boolean;
}

export interface Layout {
  id: LayoutId;
  rows: KeyDef[][];
  /** Dead key name -> (letter -> composed character). */
  dead: Record<string, Record<string, string>>;
}

/** The Enter key's character: the mark at the end of a target that waits for Enter. */
export const ENTER = '↵';

const k = (code: string, base: string, shift: string, finger: Finger, extra: Partial<KeyDef> = {}): KeyDef => ({ code, base, shift, finger, ...extra });

const ACUTE: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý', l: 'ĺ', r: 'ŕ' };
const CARON: Record<string, string> = { c: 'č', d: 'ď', l: 'ľ', n: 'ň', s: 'š', t: 'ť', z: 'ž' };
const withCapitals = (m: Record<string, string>) =>
  Object.fromEntries(Object.entries(m).flatMap(([a, b]) => [[a, b], [a.toUpperCase(), b.toUpperCase()]]));

/** A layout drawn on another one's keys: the same rows and fingers, these keys typing other characters. */
function relabel(from: Layout, id: LayoutId, dead: Layout['dead'], keys: Record<string, [base: string, shift: string]>): Layout {
  return { id, dead, rows: from.rows.map((row) => row.map((d) => (keys[d.code] ? { ...d, base: keys[d.code][0], shift: keys[d.code][1] } : d))) };
}

/** Every row is 15 key units wide, as on a real keyboard. */
const SK: Layout = {
  id: 'sk-qwertz',
  dead: { acute: withCapitals(ACUTE), caron: withCapitals(CARON) },
  rows: [
    [k('Backquote', ';', '°', 0), k('Digit1', '+', '1', 0), k('Digit2', 'ľ', '2', 1), k('Digit3', 'š', '3', 2), k('Digit4', 'č', '4', 3), k('Digit5', 'ť', '5', 3),
      k('Digit6', 'ž', '6', 6), k('Digit7', 'ý', '7', 6), k('Digit8', 'á', '8', 7), k('Digit9', 'í', '9', 8), k('Digit0', 'é', '0', 9), k('Minus', '=', '%', 9), k('Equal', 'dead:acute', 'dead:caron', 9),
      k('Backspace', 'backspace', 'backspace', 9, { w: 2 })],
    [k('Tab', 'tab', 'tab', 0, { w: 1.5 }), k('KeyQ', 'q', 'Q', 0), k('KeyW', 'w', 'W', 1), k('KeyE', 'e', 'E', 2), k('KeyR', 'r', 'R', 3), k('KeyT', 't', 'T', 3), k('KeyY', 'z', 'Z', 6),
      k('KeyU', 'u', 'U', 6), k('KeyI', 'i', 'I', 7), k('KeyO', 'o', 'O', 8), k('KeyP', 'p', 'P', 9), k('BracketLeft', 'ú', '/', 9), k('BracketRight', 'ä', '(', 9),
      k('EnterTop', 'enter-top', 'enter-top', 9, { w: 1.5 })],
    [k('CapsLock', 'caps', 'caps', 0, { w: 1.75 }), k('KeyA', 'a', 'A', 0), k('KeyS', 's', 'S', 1), k('KeyD', 'd', 'D', 2), k('KeyF', 'f', 'F', 3, { bump: true }), k('KeyG', 'g', 'G', 3), k('KeyH', 'h', 'H', 6),
      k('KeyJ', 'j', 'J', 6, { bump: true }), k('KeyK', 'k', 'K', 7), k('KeyL', 'l', 'L', 8), k('Semicolon', 'ô', '"', 9), k('Quote', '§', '!', 9), k('Backslash', 'ň', ')', 9), k('Enter', ENTER, ENTER, 9, { w: 1.25 })],
    [k('ShiftLeft', 'shift', 'shift', 0, { w: 2.25 }), k('KeyZ', 'y', 'Y', 0), k('KeyX', 'x', 'X', 1), k('KeyC', 'c', 'C', 2), k('KeyV', 'v', 'V', 3), k('KeyB', 'b', 'B', 3),
      k('KeyN', 'n', 'N', 6), k('KeyM', 'm', 'M', 6), k('Comma', ',', '?', 7), k('Period', '.', ':', 8), k('Slash', '-', '_', 9), k('ShiftRight', 'shift', 'shift', 9, { w: 2.75 })],
    [k('Space', ' ', ' ', 5, { w: 6.25, x: 3.75 })],
  ],
};

/** Slovak QWERTY: the Slovak layout with Y and Z in the English places. */
const SK_QWERTY = relabel(SK, 'sk-qwerty', SK.dead, { KeyY: ['y', 'Y'], KeyZ: ['z', 'Z'] });

const CS_ACUTE: Record<string, string> = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', y: 'ý' };
const CS_CARON: Record<string, string> = { c: 'č', d: 'ď', e: 'ě', n: 'ň', r: 'ř', s: 'š', t: 'ť', z: 'ž' };

/**
 * Czech QWERTZ (Windows "Czech", KBDCZ) on the Slovak keys: other letters on the digit row, `ú ) ů` and a dead
 * diaeresis for the right little finger, the ring for `Ů` on Shift left of 1. The diaeresis composes no Czech letter.
 */
const CZ = relabel(SK, 'cz-qwertz', { acute: withCapitals(CS_ACUTE), caron: withCapitals(CS_CARON), ring: withCapitals({ u: 'ů' }), diaeresis: {} }, {
  Backquote: [';', 'dead:ring'], Digit2: ['ě', '2'], Digit5: ['ř', '5'],
  BracketRight: [')', '('], Semicolon: ['ů', '"'], Backslash: ['dead:diaeresis', "'"],
});

/** Czech QWERTY (Windows "Czech (QWERTY)", KBDCZ1): the Czech layout with Y and Z in the English places. */
const CZ_QWERTY = relabel(CZ, 'cz-qwerty', CZ.dead, { KeyY: ['y', 'Y'], KeyZ: ['z', 'Z'] });

const US: Layout = {
  id: 'us-qwerty',
  dead: {},
  rows: [
    [k('Backquote', '`', '~', 0), k('Digit1', '1', '!', 0), k('Digit2', '2', '@', 1), k('Digit3', '3', '#', 2), k('Digit4', '4', '$', 3), k('Digit5', '5', '%', 3),
      k('Digit6', '6', '^', 6), k('Digit7', '7', '&', 6), k('Digit8', '8', '*', 7), k('Digit9', '9', '(', 8), k('Digit0', '0', ')', 9), k('Minus', '-', '_', 9), k('Equal', '=', '+', 9),
      k('Backspace', 'backspace', 'backspace', 9, { w: 2 })],
    [k('Tab', 'tab', 'tab', 0, { w: 1.5 }), k('KeyQ', 'q', 'Q', 0), k('KeyW', 'w', 'W', 1), k('KeyE', 'e', 'E', 2), k('KeyR', 'r', 'R', 3), k('KeyT', 't', 'T', 3), k('KeyY', 'y', 'Y', 6),
      k('KeyU', 'u', 'U', 6), k('KeyI', 'i', 'I', 7), k('KeyO', 'o', 'O', 8), k('KeyP', 'p', 'P', 9), k('BracketLeft', '[', '{', 9), k('BracketRight', ']', '}', 9),
      k('Backslash', '\\', '|', 9, { w: 1.5 })],
    [k('CapsLock', 'caps', 'caps', 0, { w: 1.75 }), k('KeyA', 'a', 'A', 0), k('KeyS', 's', 'S', 1), k('KeyD', 'd', 'D', 2), k('KeyF', 'f', 'F', 3, { bump: true }), k('KeyG', 'g', 'G', 3), k('KeyH', 'h', 'H', 6),
      k('KeyJ', 'j', 'J', 6, { bump: true }), k('KeyK', 'k', 'K', 7), k('KeyL', 'l', 'L', 8), k('Semicolon', ';', ':', 9), k('Quote', "'", '"', 9), k('Enter', ENTER, ENTER, 9, { w: 2.25 })],
    [k('ShiftLeft', 'shift', 'shift', 0, { w: 2.25 }), k('KeyZ', 'z', 'Z', 0), k('KeyX', 'x', 'X', 1), k('KeyC', 'c', 'C', 2), k('KeyV', 'v', 'V', 3), k('KeyB', 'b', 'B', 3),
      k('KeyN', 'n', 'N', 6), k('KeyM', 'm', 'M', 6), k('Comma', ',', '<', 7), k('Period', '.', '>', 8), k('Slash', '/', '?', 9), k('ShiftRight', 'shift', 'shift', 9, { w: 2.75 })],
    [k('Space', ' ', ' ', 5, { w: 6.25, x: 3.75 })],
  ],
};

export const LAYOUTS: Record<LayoutId, Layout> = { 'sk-qwertz': SK, 'sk-qwerty': SK_QWERTY, 'cz-qwertz': CZ, 'cz-qwerty': CZ_QWERTY, 'us-qwerty': US };

export const LAYOUT_IDS = Object.keys(LAYOUTS) as LayoutId[];

export function allKeys(layout: Layout): KeyDef[] {
  return layout.rows.flat();
}

/** Whether two layouts type the same characters (Slovak QWERTZ and QWERTY), only on other keys. */
export function sameCharacters(a: Layout, b: Layout): boolean {
  const chars = (l: Layout) => [...new Set(allKeys(l).flatMap((d) => [d.base, d.shift]).concat(Object.values(l.dead).flatMap((t) => Object.values(t))))].sort().join('');
  return chars(a) === chars(b);
}

export function keyByCode(layout: Layout, code: string): KeyDef | undefined {
  return allKeys(layout).find((d) => d.code === code);
}

/** The key where the right little finger rests on the home row (`ô`, `ů`, `;`). */
export function homePinkyKey(layout: Layout): string {
  return layout.rows[2].find((d) => d.finger === 9)!.base;
}

/** Shift is pressed by the pinky of the other hand than the letter. */
function shiftFor(def: KeyDef): string {
  return def.finger <= 4 ? 'ShiftRight' : 'ShiftLeft';
}

/** Key presses needed for one character; empty when the layout cannot type it. */
export function stepsFor(layout: Layout, ch: string): KeyStep[] {
  for (const def of allKeys(layout)) {
    if (def.base === ch) return [{ code: def.code, shift: false }];
    if (def.shift === ch) return [{ code: def.code, shift: true }];
  }
  for (const [name, table] of Object.entries(layout.dead)) {
    const letter = Object.keys(table).find((l) => table[l] === ch);
    if (!letter) continue;
    const deadKey = allKeys(layout).find((d) => d.base === `dead:${name}` || d.shift === `dead:${name}`)!;
    const letterSteps = stepsFor(layout, letter);
    if (!letterSteps.length) continue;
    return [{ code: deadKey.code, shift: deadKey.shift === `dead:${name}` }, ...letterSteps];
  }
  return [];
}

/** The Shift key code to show for a shifted step. */
export function shiftKeyFor(layout: Layout, step: KeyStep): string | null {
  if (!step.shift) return null;
  const def = keyByCode(layout, step.code);
  return def ? shiftFor(def) : 'ShiftLeft';
}

export function fingerFor(layout: Layout, ch: string): Finger | null {
  const steps = stepsFor(layout, ch);
  if (!steps.length) return null;
  return keyByCode(layout, steps[steps.length - 1].code)?.finger ?? null;
}

/** The home row keys under the fingers at rest (the thumbs rest on the space bar). */
const HOME_CODES: Partial<Record<Finger, string>> = { 0: 'KeyA', 1: 'KeyS', 2: 'KeyD', 3: 'KeyF', 6: 'KeyJ', 7: 'KeyK', 8: 'KeyL', 9: 'Semicolon' };

/** The key a finger rests on, or null for the thumbs. */
export function homeKey(layout: Layout, finger: Finger): string | null {
  const code = HOME_CODES[finger];
  return code ? keyByCode(layout, code)?.base ?? null : null;
}

/** The letters of the Latin alphabet without marks: what every layout types and no tip needs to name. */
const PLAIN = /^[a-z]$/;
const isLetter = (ch: string): boolean => /^\p{L}$/u.test(ch);

/** The letter keys of a row, as printed (unshifted). */
const rowLetters = (layout: Layout, row: number): string[] => layout.rows[row].map((d) => d.base).filter(isLetter);

/** Whether the layout has dead keys (an accent pressed before its letter). */
export const hasDeadKeys = (layout: Layout): boolean => Object.keys(layout.dead).length > 0;

/** The letters on the digit row without Shift (`ľ š č ť ž ý á í é` on Slovak keyboards), empty on US. */
export const lettersOnDigitRow = (layout: Layout): string[] => rowLetters(layout, 0);

/** Whether Y and Z sit swapped against the US keyboard (QWERTZ). */
export const swapsYZ = (layout: Layout): boolean => keyByCode(layout, 'KeyY')?.base === 'z';

/** The right little finger's letter keys beyond `p` and `l` (`ú ä ô ň` on Slovak keyboards), the digit row not counted. */
export const pinkyLetters = (layout: Layout): string[] =>
  layout.rows.slice(1).flatMap((row) => row.filter((d) => d.finger === 9 && isLetter(d.base) && !PLAIN.test(d.base)).map((d) => d.base));

/** Every letter the layout types that is not plain `a-z`: on its own key, on a shifted key or through a dead key. */
export function diacritics(layout: Layout): Set<string> {
  const chars = allKeys(layout).flatMap((d) => [d.base, d.shift]).concat(Object.values(layout.dead).flatMap((t) => Object.values(t)));
  return new Set(chars.filter((c) => isLetter(c) && !PLAIN.test(c.toLowerCase())).map((c) => c.toLowerCase()));
}

/** The keys a parent adds with one button: the home row under the fingers, the plain letters of the top and of the bottom row. */
export function rowPresets(layout: Layout): { home: string; top: string; bottom: string } {
  const home = ([3, 6, 2, 7, 1, 8, 0, 9] as Finger[]).map((f) => homeKey(layout, f)).join('');
  const plain = (row: number) => rowLetters(layout, row).filter((c) => PLAIN.test(c)).join('');
  return { home, top: plain(1), bottom: plain(3) };
}

export function canType(layout: Layout, ch: string): boolean {
  return stepsFor(layout, ch).length > 0;
}

/**
 * Notices when typed characters fit another layout better than the profile's,
 * for example `y`/`z` swapped or digits instead of `ľščť`.
 */
export class LayoutMismatchDetector {
  private votes = new Map<LayoutId, number>();
  /** Other layouts, those of the same language first (the likelier mix-up). */
  private others: LayoutId[];

  constructor(private layout: LayoutId, private threshold = 3) {
    const lang = layout.slice(0, 2);
    this.others = (Object.keys(LAYOUTS) as LayoutId[]).filter((id) => id !== layout)
      .sort((a, b) => Number(b.startsWith(lang)) - Number(a.startsWith(lang)));
  }

  /**
   * Feeds one key event; returns the suspected layout once the evidence is strong enough. A key card gives
   * the character it asks for: its own physical key typing another layout's character is evidence enough.
   */
  observe(code: string, key: string, shift: boolean, asked?: string): LayoutId | null {
    const mine = keyByCode(LAYOUTS[this.layout], code);
    if (!mine || key.length !== 1) return null;
    const lower = key.toLowerCase();
    const typed = (d: KeyDef | undefined) => !!d && (shift ? d.shift : d.base).toLowerCase() === lower;
    if (typed(mine)) {
      for (const [id, n] of this.votes) this.votes.set(id, Math.max(0, n - 1));
      return null;
    }
    const fits = this.others.filter((id) => typed(keyByCode(LAYOUTS[id], code)));
    for (const id of fits) this.votes.set(id, (this.votes.get(id) ?? 0) + 1);
    const askedKey = !!asked && stepsFor(LAYOUTS[this.layout], asked).some((s) => s.code === code);
    return fits.find((id) => askedKey || this.votes.get(id)! >= this.threshold) ?? null;
  }
}
