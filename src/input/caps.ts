/** Seconds before the Caps Lock line is said again while spoiled presses go on. */
const REPEAT_S = 8;

/** A letter wrong only by its case while Caps Lock is on: the lock's doing, not the child's. */
export function capsSlip(ch: string, caps: boolean | undefined, expected: string | null | undefined): boolean {
  return !!caps && !!expected && ch !== expected && ch.toLowerCase() === expected.toLowerCase();
}

/** When the Caps Lock line is said: at the first spoiled press and again while they go on, until a press without the lock. */
export class CapsNotice {
  private saidAt: number | null = null;

  /** A spoiled press at `time` (ms): true when the line is due. */
  due(time: number): boolean {
    if (this.saidAt !== null && time - this.saidAt < REPEAT_S * 1000) return false;
    this.saidAt = time;
    return true;
  }

  /** A press without Caps Lock: true when it ends a notice. */
  end(): boolean {
    const was = this.saidAt !== null;
    this.saidAt = null;
    return was;
  }
}
