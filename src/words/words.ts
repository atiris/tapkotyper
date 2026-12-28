import { Rng } from '../engine/rng';
import { twice } from '../engine/twice';
import { detectLanguage, isLang } from '../i18n/i18n';
import { isOwnRef, ownId, ownLang } from '../i18n/own-langs';
import { LAYOUTS, type Layout, canType } from '../keyboard/layouts';
import { DIACRITICS, SHIFT_L, SHIFT_R, SPACE, isLetterKey, shiftKeyOf } from '../learning/lessons';
import type { LangRef, OwnMix } from '../storage/schema';

const VOWELS = new Set([...'aeiouyáéíóúýäôěů']);
export const DIGITS = new Set([...'0123456789']);
/** Pseudo-words must not contain these (sk, cs, en). */
const BLOCK = ['sex', 'fuck', 'shit', 'piss', 'kurv', 'pič', 'kokot', 'jeb', 'hovn', 'debil', 'srat', 'prd', 'ass', 'dick', 'cock', 'fag', 'nazi', 'kill', 'dead', 'hitl', 'nig', 'cum', 'tit', 'pis', 'kret', 'idiot', 'hnus', 'smrt', 'kurev', 'píč', 'mrd', 'čurák', 'sráč', 'srát', 'šuk'];

const cache = new Map<string, Promise<string[]>>();

/** Loads the word list of a language (`public/words/<lang>.json`), once; a failed load is not kept. */
export function loadWords(lang: string): Promise<string[]> {
  if (!cache.has(lang)) {
    const p = twice(() => fetch(`${import.meta.env.BASE_URL}words/${lang}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`words ${lang}: ${r.status}`);
        return r.json() as Promise<{ words?: string[] }>;
      })
      .then((d) => (d.words ?? []).map((w) => w.normalize('NFC'))));
    p.catch(() => cache.delete(lang));
    cache.set(lang, p);
  }
  return cache.get(lang)!;
}

/** The word list of a language as players point to it: an own language's typeable words (its base's list when it has none). */
export async function loadWordsOf(ref: LangRef): Promise<string[]> {
  if (!isOwnRef(ref)) return loadWords(isLang(ref) ? ref : detectLanguage());
  const own = await ownLang(ownId(ref)).catch(() => null);
  if (!own) return loadWords(detectLanguage());
  const words = gameWords(own.words, LAYOUTS[own.layout]);
  return words.length ? words : loadWords(own.base);
}

/** An own word list as the game takes it: lower case, each once, only words the layout can type. */
export function gameWords(words: string[], layout: Layout): string[] {
  return [...new Set(words.map((w) => w.normalize('NFC').toLowerCase()))].filter((w) => w && [...w].every((c) => canType(layout, c)));
}

/** Sounds as a dictation hears them (Slovak and Czech): `ch`, `dz` and `dž` are one sound each. */
const SOUND = /ch|dz|dž|./gu;
/** Voiced consonants with a voiceless pair; they sound voiceless at the end of a word or before a voiceless one. */
const VOICED = new Set(['b', 'd', 'ď', 'g', 'h', 'z', 'ž', 'dz', 'dž']);
const VOICELESS = new Set(['p', 't', 'ť', 'k', 'ch', 's', 'š', 'c', 'č', 'f']);
const IY = new Set([...'iíyý']);

/**
 * No voiced consonant at the end, no voicing pair of mixed voicing side by side, and no i or y after a consonant that
 * takes both (`bothWays`). `v` turns voiceless itself but voices nothing before it; `ř` counts as neither.
 */
function voicingSafe(word: string, bothWays: Set<string>): boolean {
  const sounds = word.match(SOUND) ?? [];
  const last = sounds[sounds.length - 1];
  if (last && (VOICED.has(last) || last === 'v')) return false;
  for (let i = 1; i < sounds.length; i++) {
    const [a, b] = [sounds[i - 1], sounds[i]];
    if ((VOICED.has(a) || a === 'v') && VOICELESS.has(b)) return false;
    if (VOICELESS.has(a) && VOICED.has(b)) return false;
    if (bothWays.has(a) && IY.has(b)) return false;
  }
  return true;
}

const SK_BOTH_WAYS = new Set([...'bflmprsvz']);
const CS_BOTH_WAYS = new Set([...'bflmpsvz']);
/** Czech letters the ear cannot tell from another spelling: `ů` and `ú` (one sound), `ě` after b p v f m (`oběd` and `objem`). */
const CS_UNHEARD = /[ůú]|[bpvfm]ě/u;

/** The dictation rules per language code; a language without rules says every word. */
const HEARD_SAFE: Record<string, (word: string) => boolean> = {
  sk: (w) => voicingSafe(w, SK_BOTH_WAYS),
  cs: (w) => !CS_UNHEARD.test(w) && voicingSafe(w, CS_BOTH_WAYS),
};

/** The spelling of a word follows from hearing it, so a dictation may say it. */
export function heardSafe(word: string, lang?: string): boolean {
  return lang && Object.hasOwn(HEARD_SAFE, lang) ? HEARD_SAFE[lang](word) : true;
}

export function isBlocked(word: string): boolean {
  const w = word.toLowerCase();
  return BLOCK.some((b) => w.includes(b));
}

/** Own words and text, and the share of targets taken from them (0..1). */
export interface WordSourceOwn {
  words: string[];
  text: string;
  share: number;
}

export interface WordOptions {
  keys: string[];
  len: [number, number];
  noDiacritics: boolean;
  /** Per key weight; weak keys get more. */
  weights?: Record<string, number>;
  /** Keys that should appear in most targets (newly introduced keys, punctuation and Shifts too). */
  focus?: string[];
  /** The keyboard; capitals need it (which Shift, can it be typed). */
  layout?: Layout;
  /** Keys the child has mastered: a letter no word holds comes only rarely then. */
  mastered?: string[];
  /** 0..1 how well each Shift goes; capitals grow from 1 target in 6 to every phrase start. */
  shiftMastery?: Record<string, number>;
  /** The parent's (or a task's) own words and text. */
  own?: WordSourceOwn;
  /** The language of the words; a dictation checks its spelling by ear (`heardSafe`). */
  lang?: LangRef;
  /** Made-up words mixed in with the dictionary's (key drills); otherwise they come only while the known letters make too few real words. */
  pseudo?: boolean;
  seed?: number;
}

/** Share of targets from own words and text for each mix choice. */
export const OWN_SHARE: Record<OwnMix, number> = { off: 0, some: 0.25, half: 0.5, most: 0.8 };
export const OWN_WORDS_MAX = 300;
export const OWN_WORD_LEN = 30;
export const OWN_TEXT_MAX = 4000;

/** Own words from the editor: one per line or separated by commas and spaces, each once, as typed. */
export function parseOwnWords(text: string): string[] {
  const words = text.normalize('NFC').split(/[\s,;]+/).map((w) => w.trim()).filter((w) => w && w.length <= OWN_WORD_LEN);
  return [...new Set(words)].slice(0, OWN_WORDS_MAX);
}

/** Own words with a character the layout cannot type at all; they are skipped. */
export function untypableWords(words: string[], layout: Layout): string[] {
  return words.filter((w) => [...w].some((c) => !canType(layout, c)));
}

/** Own text with whitespace made single spaces and characters the layout cannot type left out. */
export function typableText(text: string, layout: Layout): { text: string; dropped: string[] } {
  const dropped = new Set<string>();
  const kept = [...text.normalize('NFC').replace(/\s+/g, ' ')].filter((c) => {
    const ok = c === ' ' || canType(layout, c);
    if (!ok) dropped.add(c);
    return ok;
  });
  return { text: kept.join('').replace(/ {2,}/g, ' ').trim(), dropped: [...dropped] };
}

/**
 * Own text as targets in reading order: sentences and their comma parts, each cut into
 * pieces of at most `maxWords` words and, where a piece has more words, `maxChars` characters.
 */
export function textPhrases(text: string, maxWords: number, maxChars = Infinity): string[] {
  const parts = text.match(/[^.!?,;:]+[.!?,;:]*/g) ?? [];
  const out: string[] = [];
  for (const part of parts) {
    let piece: string[] = [];
    for (const w of part.trim().split(' ').filter(Boolean)) {
      if (piece.length && (piece.length >= maxWords || [...piece, w].join(' ').length > maxChars)) {
        out.push(piece.join(' '));
        piece = [];
      }
      piece.push(w);
    }
    if (piece.length) out.push(piece.join(' '));
  }
  return out;
}

export function letterKeys(keys: string[], noDiacritics: boolean): string[] {
  return keys.filter((k) => isLetterKey(k) && !(noDiacritics && DIACRITICS.has(k)));
}

export function filterWords(words: string[], letters: Set<string>, len: [number, number]): string[] {
  return words.filter((w) => w.length >= len[0] && w.length <= len[1] && [...w].every((c) => letters.has(c)));
}

/** Rates of punctuation in phrases: normal, and while the key is the one being learned. */
const MARK_RATE: Record<string, [number, number]> = {
  '.': [1 / 3, 0.6], ',': [1 / 5, 0.6], '?': [1 / 8, 0.5], '!': [1 / 10, 0.5], ':': [1 / 10, 0.5], '-': [1 / 10, 0.5],
};
/** A punctuation mark or a digit: a single word holds it only when asked for (`WordSource.marked`). */
export function isMarkKey(key: string): boolean {
  return Object.hasOwn(MARK_RATE, key) || DIGITS.has(key);
}
/** Capitals while a Shift is new, and while it is the one being learned. */
const CAPITAL_START = 1 / 6;
const CAPITAL_FOCUS = 0.6;
/** Story targets that fly or fall stay short: words of at most 5 letters, 12 characters in all. */
const SHORT_WORD = 5;
const SHORT_TOTAL = 12;
/** Dictionary words the known letters must make before real words are picked over made-up ones. */
const REAL_MIN = 8;
/** Below this many dictionary words a word comes at most USES_MAX times; then made-up words fill in. */
const SMALL_POOL = 40;
const USES_MAX = 2;
/**
 * Share of targets that are made-up words with a known letter none of the dictionary words holds: while such a letter
 * is in focus or not mastered, and once it is mastered.
 */
const STRAY_SHARE = 0.2;
const STRAY_MASTERED_SHARE = 0.04;
/** The random words a pick weighs; with a focus letter half of them hold it. */
const SAMPLE = 16;
/** Share of targets that are digit groups; with a digit in focus more, and the share of their digits that are that digit. */
const DIGIT_SHARE = 0.15;
const DIGIT_FOCUS_SHARE = 0.45;
const DIGIT_FOCUS_DIGITS = 0.5;

/** Every letter some word of a dictionary holds, its names apart (they come only with a capital), worked out once per dictionary. */
const heldLetters = new WeakMap<string[], Set<string>>();
function lettersOf(dict: string[]): Set<string> {
  let set = heldLetters.get(dict);
  if (!set) {
    set = new Set();
    for (const w of dict) if (w[0] === w[0].toLowerCase()) for (const c of w.normalize('NFC')) set.add(c);
    heldLetters.set(dict, set);
  }
  return set;
}

/** Endless supply of practice targets for a key set: words, and phrases once space is known. */
export class WordSource {
  readonly rng: Rng;
  private letters: string[];
  private pool: string[];
  /** Known letters that no word of the dictionary holds (ô among English words): they come only in made-up words. */
  private strays: string[];
  /** The stray letters in focus or not mastered yet, and the mastered others. */
  private dueStrays: string[];
  private masteredStrays: string[];
  /** The words of a word pool by the letters they hold; made when first needed. */
  private byLetter = new WeakMap<string[], Map<string, string[]>>();
  /** Dictionary words a dictation says: no apostrophe, spelled as heard; made when first needed. */
  private heardWords: string[] | null = null;
  private digits: string[];
  /** The dictionary's proper nouns (names, towns, places), lower-cased; they come only with a capital. */
  private names: string[];
  private space: boolean;
  private keys: Set<string>;
  readonly focus: Set<string>;
  private recent: string[] = [];
  /** How often each word came, for a small word list's limit. */
  private uses = new Map<string, number>();
  private ownWords: string[];
  private ownText: string;
  /** Own words found in the dictionary and spelled as heard, the only ones a dictation says; made when first needed. */
  private dictOwn: string[] | null = null;
  /** Own text cut for each target size, with the place reached in it. */
  private ownPhrases = new Map<string, { list: string[]; at: number }>();
  /**
   * The targets are heard (dictation), so only what a voice says clearly: dictionary words whose
   * spelling the ear decides (own ones only when the dictionary has them), and single letters while
   * the known letters make too few of them; no own text, digits, capitals or marks.
   */
  heard = false;

  constructor(private readonly dict: string[], private opts: WordOptions) {
    this.rng = new Rng(opts.seed);
    this.letters = letterKeys(opts.keys, opts.noDiacritics);
    if (!this.letters.length) this.letters = ['f', 'j'];
    this.keys = new Set(opts.keys);
    this.focus = new Set(opts.focus ?? []);
    const set = new Set(this.letters);
    const len: [number, number] = [Math.max(1, opts.len[0]), Math.max(opts.len[0], opts.len[1])];
    this.names = dict.filter((w) => w[0] !== w[0].toLowerCase()).map((n) => n.normalize('NFC').toLowerCase()).filter((n) => [...n].every((c) => set.has(c)));
    if (this.keys.has("'")) set.add("'");
    this.pool = filterWords(dict, set, len);
    const held = lettersOf(dict);
    this.strays = this.letters.filter((c) => !held.has(c));
    const mastered = new Set(opts.mastered);
    this.dueStrays = this.strays.filter((c) => this.focus.has(c) || !mastered.has(c));
    this.masteredStrays = this.strays.filter((c) => !this.dueStrays.includes(c));
    this.digits = opts.keys.filter((k) => DIGITS.has(k));
    this.space = this.keys.has(SPACE);
    const lay = opts.layout;
    const own = opts.own;
    this.ownWords = own && lay ? own.words.filter((w) => !untypableWords([w], lay).length) : own?.words ?? [];
    this.ownText = own && lay ? typableText(own.text, lay).text : own?.text ?? '';
  }

  /**
   * Next target of at most `words` words (more than one only once space is known), each at
   * most `maxLen` letters; tries to start with a letter not in `avoidFirst` (targets already on screen).
   * `minWords` above 2 asks for a sentence of `minWords` to `words` words.
   */
  next(avoidFirst: Set<string> = new Set(), maxLen?: number, words = 1, minWords = 2): string {
    const own = this.opts.own && this.rng.chance(this.opts.own.share) ? (this.heard ? this.heardOwn(avoidFirst, maxLen) : this.ownTarget(avoidFirst, maxLen, words)) : null;
    if (own) return this.remember(own);
    maxLen ??= this.opts.len[1];
    let target = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      target = this.candidate(maxLen, words, minWords);
      if (!avoidFirst.has(target[0].toLowerCase()) && !this.recent.includes(target)) break;
    }
    // A small word list keeps its fresh words on letters already on screen: a recent real word with another first letter beats a clash.
    if (avoidFirst.has(target[0].toLowerCase()) && !this.heard) {
      const apart = this.realPool(this.pool).filter((w) => w.length <= maxLen && !avoidFirst.has(w[0]));
      if (apart.length) target = this.rng.pick(apart);
    }
    return this.remember(target);
  }

  /**
   * One target with this punctuation mark or digit (a known key): a group of two or three digits that holds it, or a
   * short word of at most `maxLen` letters with the mark after it; `,` `:` `-` join two such words once space is known.
   */
  marked(key: string, avoidFirst: Set<string>, maxLen: number): string {
    let target = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      target = DIGITS.has(key) ? this.digitsWith(key) : this.wordWith(key, Math.min(maxLen, SHORT_WORD));
      if (!avoidFirst.has(target[0]) && !this.recent.includes(target)) break;
    }
    return this.remember(target);
  }

  private wordWith(mark: string, maxLen: number): string {
    const letters = [...this.focus].filter((k) => this.letters.includes(k));
    const word = () => this.word(maxLen, letters.length ? this.rng.pick(letters) : null, false);
    if (!this.space || !',:-'.includes(mark)) return word() + mark;
    return word() + (mark === '-' ? mark : `${mark} `) + word();
  }

  private digitsWith(digit: string): string {
    const group = Array.from({ length: this.rng.int(2, 3) }, () => this.rng.pick(this.digits));
    group[this.rng.int(0, group.length - 1)] = digit;
    return group.join('');
  }

  /** Puts other keys in focus, from the next target on. */
  refocus(keys: string[]): void {
    this.focus.clear();
    for (const k of keys) this.focus.add(k);
  }

  /** The key is one of the source's keys. */
  knows(key: string): boolean {
    return this.keys.has(key);
  }

  private remember(target: string): string {
    for (const w of target.toLowerCase().split(/[^\p{L}']+/u)) if (w) this.uses.set(w, (this.uses.get(w) ?? 0) + 1);
    this.recent.push(target);
    if (this.recent.length > 12) this.recent.shift();
    return target;
  }

  /**
   * An own word, or the next piece of own text in order; null when nothing fits. The
   * word length setting does not apply to own words, only a small object's `limit` does.
   */
  private ownTarget(avoidFirst: Set<string>, limit: number | undefined, words: number): string | null {
    const r = this.rng;
    const fits = (w: string) => limit === undefined || w.length <= limit;
    const list = this.ownWords.filter(fits);
    if (this.ownText && (!list.length || r.chance(0.5))) {
      const key = `${words}:${limit}`;
      if (!this.ownPhrases.has(key)) {
        // Moving targets stay short, as random phrases do.
        this.ownPhrases.set(key, { list: textPhrases(this.ownText, Math.max(1, words), words <= 2 ? SHORT_TOTAL : Infinity), at: 0 });
      }
      const text = this.ownPhrases.get(key)!;
      const piece = text.list[text.at % text.list.length];
      // A piece too long for this object waits for a bigger one.
      if (piece && fits(piece)) {
        text.at++;
        return piece;
      }
    }
    if (!list.length) return null;
    const fresh = list.filter((w) => !this.recent.includes(w) && !avoidFirst.has(w[0].toLowerCase()));
    return r.pick(fresh.length ? fresh : list);
  }

  /** An own word a voice can say for a dictation: one of the dictionary as it is written there (no own text, capitals or marks); null when none fits. */
  private heardOwn(avoidFirst: Set<string>, limit: number | undefined): string | null {
    this.dictOwn ??= this.ownWords.filter((w) => this.dict.includes(w) && heardSafe(w, this.opts.lang));
    const list = this.dictOwn.filter((w) => limit === undefined || w.length <= limit);
    if (!list.length) return null;
    const fresh = list.filter((w) => !this.recent.includes(w) && !avoidFirst.has(w[0]));
    return this.rng.pick(fresh.length ? fresh : list);
  }

  private candidate(maxLen: number, words: number, minWords: number): string {
    const r = this.rng;
    // A sentence stays words; other targets are now and then a digit group.
    const digitFocus = this.digits.filter((d) => this.focus.has(d));
    if (this.digits.length && !this.heard && minWords <= 2 && r.chance(digitFocus.length ? DIGIT_FOCUS_SHARE : DIGIT_SHARE)) {
      return this.digitGroup(maxLen, digitFocus.length ? r.pick(digitFocus) : null);
    }
    const focusList = [...this.focus].filter((k) => this.letters.includes(k));
    const focus = focusList.length ? r.pick(focusList) : null;
    const n = this.phraseLength(words, minWords);
    const short = words <= 2;
    const perWord = n === 1 ? maxLen : Math.min(maxLen, short ? SHORT_WORD : this.opts.len[1]);
    let list = Array.from({ length: n }, () => this.word(perWord, focus, n > 1));
    if (short && n > 1 && list.join(' ').length > SHORT_TOTAL) list = list.slice(0, 1);
    if (this.heard) return list.join(' ');
    list[0] = this.capitalize(list[0], perWord, focus, n > 1);
    if (words <= 1) return list[0];
    return this.punctuate(list);
  }

  private digitGroup(maxLen: number, focus: string | null): string {
    const r = this.rng;
    const others = this.digits.filter((d) => d !== focus);
    const digit = () => (focus && (!others.length || r.chance(DIGIT_FOCUS_DIGITS)) ? focus : r.pick(others));
    return Array.from({ length: r.int(1, Math.min(3, maxLen)) }, digit).join('');
  }

  /** How many words: one before space is known; story targets one or two, calm modes two to four, sentences as asked. */
  private phraseLength(words: number, minWords: number): number {
    const r = this.rng;
    if (!this.space || words <= 1) return 1;
    if (minWords > 2) return r.int(minWords, Math.max(minWords, words));
    const inner = [',', ':', '-'].some((k) => this.keys.has(k) && this.focus.has(k));
    if (words === 2) return this.focus.has(SPACE) || inner || r.chance(0.6) ? 2 : 1;
    return r.int(2, Math.max(2, Math.min(words, this.keys.has(',') ? 4 : 3)));
  }

  private word(maxLen: number, focus: string | null, inPhrase: boolean): string {
    const r = this.rng;
    if (this.heard) return this.heardPool().length >= REAL_MIN ? this.pickReal(maxLen, focus) : this.weightedLetter(focus);
    // Chunk pairs like `fj jf` for the first keys.
    if (this.letters.length <= 4) return this.drill(inPhrase ? Math.min(2, maxLen) : maxLen, focus);
    if (this.focus.has("'") && this.keys.has("'") && r.chance(0.5)) {
      const own = this.pool.filter((w) => w.includes("'") && w.length <= maxLen);
      if (own.length) return r.pick(own);
    }
    const real = this.pool.length >= REAL_MIN;
    if (real && this.dueStrays.length && r.chance(STRAY_SHARE)) return this.strayWord(maxLen, this.dueStrays);
    if (real && this.masteredStrays.length && r.chance(STRAY_MASTERED_SHARE)) return this.strayWord(maxLen, this.masteredStrays);
    if (real && (!this.opts.pseudo || r.chance(this.pool.length >= 40 ? 0.9 : 0.6))) return this.pickReal(maxLen, focus);
    return this.pseudo(maxLen, focus);
  }

  /** The Shift a capital of `ch` needs, when that Shift is known and the capital can be typed. */
  private shiftFor(ch: string): string | null {
    const lay = this.opts.layout;
    if (!lay) return null;
    const cap = ch.toUpperCase();
    const shift = shiftKeyOf(lay, cap);
    return shift && this.keys.has(shift) && canType(lay, cap) ? shift : null;
  }

  /** A capital only at the start: a name, or the first word; more often as the Shift gets better. */
  private capitalize(first: string, maxLen: number, focus: string | null, inPhrase: boolean): string {
    const r = this.rng;
    // A made-up word with a stray letter stays as it is: no capital on top.
    const stray = (w: string) => this.strays.some((c) => w.includes(c));
    if (stray(first)) return first;
    const learning = [SHIFT_L, SHIFT_R].filter((k) => this.focus.has(k) && this.keys.has(k));
    const serves = (w: string) => !stray(w) && learning.includes(this.shiftFor(w[0]) ?? '');
    let word = first;
    // While a Shift is learned, look for a start it serves.
    for (let i = 0; learning.length && i < 6 && !serves(word); i++) word = this.word(maxLen, focus, inPhrase);
    if (!serves(word)) word = first;
    const shift = this.shiftFor(word[0]);
    if (!shift) return first;
    let rate = learning.includes(shift) ? CAPITAL_FOCUS : CAPITAL_START + (1 - CAPITAL_START) * (this.opts.shiftMastery?.[shift] ?? 0);
    if (DIACRITICS.has(word[0])) rate /= 4;
    if (!r.chance(rate)) return first;
    const names = this.names.filter((n) => n.length <= maxLen + 2 && this.shiftFor(n[0]) === shift && !DIACRITICS.has(n[0]));
    if (names.length && r.chance(0.35)) word = r.pick(names);
    return word[0].toUpperCase() + word.slice(1);
  }

  /** Joins words with spaces; maybe a comma, colon or hyphen inside and a period, question or exclamation mark at the end. */
  private punctuate(list: string[]): string {
    const r = this.rng;
    const rate = (k: string) => (this.keys.has(k) ? MARK_RATE[k][this.focus.has(k) ? 1 : 0] : 0);
    const joins = list.map(() => ' ');
    if (list.length > 1) {
      if (r.chance(rate(','))) joins[0] = ', ';
      else if (r.chance(rate(':'))) joins[0] = ': ';
      else if (r.chance(rate('-'))) joins[0] = '-';
    }
    let text = list.map((w, i) => (i ? joins[i - 1] : '') + w).join('');
    const end = ['?', '!', '.'].find((k) => r.chance(rate(k)));
    if (end) text += end;
    return text;
  }

  private heardPool(): string[] {
    this.heardWords ??= this.pool.filter((w) => !w.includes("'") && heardSafe(w, this.opts.lang));
    return this.heardWords;
  }

  /**
   * Weighted pick from a random sample of real words. With a focus letter half of the sample holds it (a rare letter's
   * words are seldom among random ones); when none of them fits the length, the shortest ones do.
   */
  private pickReal(maxLen: number, focus: string | null): string {
    const pool = this.realPool(this.heard ? this.heardPool() : this.pool);
    if (!pool.length) return this.heard ? this.weightedLetter(focus) : this.pseudo(maxLen, focus);
    const holding = focus ? this.holding(pool, focus) : [];
    // Its words are used up (`gala` alone holds an early g): made-up ones bring it on. A dictation and a stray letter have their own way.
    if (focus && !holding.length && !this.heard && !this.strays.includes(focus) && this.rng.chance(0.5)) return this.madeUp(maxLen, focus);
    let fit = holding.filter((w) => w.length <= maxLen);
    if (!fit.length && holding.length) {
      const shortest = holding.reduce((n, w) => Math.min(n, w.length), Infinity);
      fit = holding.filter((w) => w.length === shortest);
    }
    const sample = fit.length ? Array.from({ length: SAMPLE / 2 }, () => this.rng.pick(fit)) : [];
    // The other half without it, so it stays in about half of the words; a few tries, a word may need several.
    const other = fit.length && holding.length < pool.length ? focus : null;
    for (let i = 0; i < SAMPLE * 4 && sample.length < SAMPLE; i++) {
      const w = this.rng.pick(pool);
      if (w.length <= maxLen && !(other && w.includes(other))) sample.push(w);
    }
    // Few short words among long ones: the short ones themselves before anything made up.
    if (!sample.length) {
      const short = pool.filter((w) => w.length <= maxLen);
      if (!short.length) return this.heard ? this.weightedLetter(focus) : this.pseudo(maxLen, focus);
      for (let i = 0; i < SAMPLE; i++) sample.push(this.rng.pick(short));
    }
    const weights = sample.map((w) => {
      let s = 0;
      for (const c of w) s += this.opts.weights?.[c] ?? 1;
      let score = s / w.length;
      if (this.recent.includes(w)) score *= 0.05;
      return score * score;
    });
    return sample[this.rng.weighted(weights)];
  }

  /** The words of the pool that hold the letter; an index for a big pool, which stays the same between picks. */
  private holding(pool: string[], letter: string): string[] {
    if (pool.length < SMALL_POOL) return pool.filter((w) => w.includes(letter));
    let index = this.byLetter.get(pool);
    if (!index) {
      index = new Map();
      for (const w of pool) {
        for (const c of new Set(w)) {
          const list = index.get(c);
          if (list) list.push(w);
          else index.set(c, [w]);
        }
      }
      this.byLetter.set(pool, index);
    }
    return index.get(letter) ?? [];
  }

  /** The words still free to come: a small list's words come at most USES_MAX times each (a dictation keeps its few words rather than spell letters). */
  private realPool(pool: string[]): string[] {
    return pool.length >= SMALL_POOL || this.heard ? pool : pool.filter((w) => (this.uses.get(w) ?? 0) < USES_MAX);
  }

  /** Letter patterns for tiny key sets, e.g. `fff jjj fj jf`. */
  drill(maxLen: number, focus: string | null = null): string {
    const r = this.rng;
    const pickKey = () => this.weightedLetter(focus);
    const a = pickKey();
    const b = pickKey();
    // Short rhythmic patterns: aaa, ab, aba, aab, abab, aabb.
    const patterns = [a.repeat(3), a + b, a + b + a, a + a + b, a + b + a + b, a + a + b + b];
    const w = patterns[r.int(0, patterns.length - 1)];
    return w.slice(0, Math.max(1, maxLen));
  }

  /** A made-up word holding one of these stray letters, its other letters without accents. */
  private strayWord(maxLen: number, strays: string[]): string {
    const ch = this.rng.pick(strays);
    return this.madeUp(maxLen, ch, this.letters.filter((c) => c === ch || !DIACRITICS.has(c)));
  }

  /** A made-up word, or a letter pattern, that holds the letter. */
  private madeUp(maxLen: number, ch: string, letters = this.letters): string {
    for (let i = 0; i < 8; i++) {
      const w = this.pseudo(maxLen, ch, letters);
      if (w.includes(ch)) return w;
    }
    return this.drill(maxLen, ch);
  }

  /** Pronounceable pseudo-word from the allowed letters (consonant / vowel alternation). */
  pseudo(maxLen: number, focus: string | null, letters = this.letters): string {
    const r = this.rng;
    const vowels = letters.filter((c) => VOWELS.has(c));
    const consonants = letters.filter((c) => !VOWELS.has(c));
    if (!vowels.length || !consonants.length) return this.drill(Math.min(maxLen, 4), focus);
    const [min, max] = this.opts.len;
    for (let attempt = 0; attempt < 20; attempt++) {
      const len = r.int(Math.max(2, min), Math.max(2, Math.min(max, maxLen, 6)));
      let w = '';
      let vowel = r.chance(0.35);
      while (w.length < len) {
        const set = vowel ? vowels : consonants;
        w += focus && set.includes(focus) && r.chance(0.4) ? focus : this.weightedFrom(set);
        vowel = !vowel;
      }
      if (!isBlocked(w)) return w;
    }
    return this.drill(maxLen, focus);
  }

  private weightedLetter(focus: string | null): string {
    if (focus && this.rng.chance(0.5)) return focus;
    return this.weightedFrom(this.letters);
  }

  private weightedFrom(set: string[]): string {
    return set[this.rng.weighted(set.map((c) => this.opts.weights?.[c] ?? 1))];
  }
}
