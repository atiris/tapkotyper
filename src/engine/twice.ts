/** Time between the two tries of a load. */
const AGAIN_MS = 1000;

/** A file the game needs did not come, twice; `ui/load-failed` tells it. */
export class LoadFailed extends Error {
  constructor(cause: unknown) {
    super('load failed', { cause });
    this.name = 'LoadFailed';
  }
}

/** Runs a load, and once more a second after it fails; throws LoadFailed when both do. */
export function twice<T>(load: () => Promise<T>): Promise<T> {
  return load()
    .catch(() => new Promise<void>((resolve) => setTimeout(resolve, AGAIN_MS)).then(load))
    .catch((e) => { throw new LoadFailed(e); });
}
