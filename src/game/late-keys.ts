import type { Target, TypingCore } from './typing';

/** Milliseconds after a word is taken during which its next letters may still arrive. */
export const LATE_MS = 500;

/**
 * A slip takes, replaces or restarts a word while a fluent child's next letters are already on their
 * way: keys that go on with the old word are no new mistakes.
 */
export class LateKeys {
  private rest = '';
  private until = 0;
  /** The letter expected at the slip may still come, or be the one left out. */
  private first = false;

  /** After a slip or a pass: when `t`, typed up to `typed` letters before it, was taken or restarted, its other letters are late. */
  taken(t: Target, typed: number, now: number): void {
    if (!t.gone && t.selectable && t.typed >= typed) return;
    this.rest = t.word.slice(typed);
    this.until = now + LATE_MS;
    this.first = true;
  }

  /** `ch` is a late letter of the old word and counts for nothing; a key the new target takes is never one. */
  drops(ch: string, now: number, core: TypingCore): boolean {
    if (!this.rest) return false;
    const at = this.rest[0] === ch ? 0 : this.first && this.rest[1] === ch ? 1 : -1;
    if (at < 0 || now > this.until || core.fits(ch)) {
      this.rest = '';
      return false;
    }
    this.rest = this.rest.slice(at + 1);
    this.first = false;
    return true;
  }
}
