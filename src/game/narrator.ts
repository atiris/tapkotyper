import { sayTime } from './pace';

/**
 * How much a narrator line matters: a `story` line (hints, rules), the `closing` line of a level (a story
 * line the results wait for) or `talk` (cheers, encouragements).
 */
export type Rank = 'closing' | 'story' | 'talk';

type Line = { text: string; seconds: number; rank: Rank };

/**
 * Which of the narrator's lines is up and for how long: it stays long enough to read (`seconds` is a
 * minimum). A story line replaces talk at once and waits for a story line still being read, only the
 * newest one waits; talk never replaces anything.
 */
export class Narrator {
  private line: Line | null = null;
  private left = 0;
  private next: Line | null = null;

  /** `show` puts a line in the bubble, null takes the bubble away. */
  constructor(private show: (text: string | null) => void) {}

  get speaking(): boolean {
    return this.line !== null;
  }

  /** Seconds until the closing line is read, 0 without one. */
  get closingLeft(): number {
    if (this.next?.rank === 'closing') return this.left + time(this.next);
    return this.line?.rank === 'closing' ? this.left : 0;
  }

  say(text: string, seconds: number, rank: Rank): void {
    const line = { text, seconds, rank };
    if (this.line) {
      if (rank === 'talk' || text === this.line.text) return;
      if (this.line.rank !== 'talk') {
        this.next = line;
        return;
      }
    }
    this.start(line);
  }

  tick(dt: number): void {
    if (!this.line || (this.left -= dt) > 0) return;
    if (!this.next) return this.hide();
    this.start(this.next);
    this.next = null;
  }

  hide(): void {
    this.line = this.next = null;
    this.show(null);
  }

  /** A line that no longer holds goes, shown or waiting; a waiting one takes its place. */
  end(text: string): void {
    if (this.next?.text === text) this.next = null;
    if (this.line?.text !== text) return;
    this.left = 0;
    this.tick(0);
  }

  /** Takes a cheer away; a story line stays until it is read. */
  hideTalk(): void {
    if (this.line?.rank === 'talk') this.hide();
  }

  private start(line: Line): void {
    this.line = line;
    this.left = time(line);
    this.show(line.text);
  }
}

function time(line: Line): number {
  return Math.max(line.seconds, sayTime(line.text));
}
