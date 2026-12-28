// Joins what two open tabs did to the stored data since both last had the same.
import { betterRun } from '../share/task';
import type { StoreData } from './schema';

/** Joins a value both tabs changed; `mine` is the newer save. */
type Rule = (base: any, mine: any, theirs: any) => unknown;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';

/** The same stored value; a field that is undefined is the same as a missing one. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && a.length !== (b as unknown as unknown[]).length) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

/** The changed one of two values; when both changed, one gone in either tab stays as this tab has it and the rest goes by the rule. */
function pick(rule: Rule, base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, theirs) || same(theirs, base)) return mine;
  if (same(mine, base)) return theirs;
  return mine === undefined || theirs === undefined ? mine : rule(base, mine, theirs);
}

const newer: Rule = (_, mine) => mine;
const higher: Rule = (_, mine, theirs) => Math.max(mine, theirs);
const bestRun: Rule = (_, mine, theirs) => (betterRun(theirs, mine) ? theirs : mine);

/** An object or a record joined key by key; `rules` for the keys that need more than the newer value. */
const fields = (rules: Record<string, Rule>, other: Rule = newer): Rule => (base, mine, theirs) => {
  const out: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const v = pick(rules[k] ?? other, base?.[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
};

/** What makes a list's entry the same one in both tabs. */
const keyOf = (x: any): unknown => (isObject(x) ? x.id ?? x.code ?? x.date ?? JSON.stringify(x) : x);

/** A list with the entries both tabs added and without those either removed; the other tab's new ones stay on top or at the end, as it put them. */
const joined = (item: Rule = newer): Rule => (base, mine, theirs) => {
  const [b, m, t] = [base ?? [], mine, theirs].map((l: any[]) => new Map(l.map((x) => [keyOf(x), x])));
  const known = [...t.keys()].findIndex((k) => b.has(k) || m.has(k));
  const added = [...t.keys()].map((k, i) => ({ k, top: i < known })).filter(({ k }) => !m.has(k));
  const keys = [...added.filter((x) => x.top), ...[...m.keys()].map((k) => ({ k })), ...added.filter((x) => !x.top)];
  return keys.map(({ k }) => pick(item, b.get(k), m.get(k), t.get(k))).filter((x) => x !== undefined);
};

const sessions: Rule = (base, mine, theirs) =>
  (joined()(base, mine, theirs) as { date: string }[]).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

const PROFILE = fields({
  companion: fields({}),
  settings: fields({}),
  surprises: joined(fields({ worlds: joined() })),
  tasks: joined(fields({ best: bestRun })),
  progress: fields({
    unlockedKeys: joined(),
    introducedKeys: joined(),
    levels: fields({}, higher),
    worldsDone: joined(),
    rewards: joined(),
    scenesSeen: joined(),
    companionsUnlocked: joined(),
    rangeFinds: joined(),
    parrots: joined(),
    parrotsWon: joined(),
    parrotFlown: joined(),
    rhythm: fields({}),
    rhythmWon: joined(),
    rhythmNoteList: joined(),
    appTips: fields({ seen: joined() }),
  }),
  stats: fields({ keys: fields({}), sessions }),
});

const STORE = fields({ profiles: joined(PROFILE), teacherTasks: joined(), notedTasks: joined() });

/**
 * This tab's data with what another tab stored: `base` is what both had last. What only one tab
 * changed is taken from it; in what both changed levels keep the better result, won things and
 * tasks are joined and the rest is this tab's, the newer save. A player removed by the other
 * tab stays only when this tab changed them.
 */
export function mergeStore(base: StoreData, mine: StoreData, theirs: StoreData): StoreData {
  return pick(STORE, base, mine, theirs) as StoreData;
}

/** Makes `target` equal to `source` while it, its fields and its lists' entries stay the same objects: screens and a running level hold them. */
export function refill<T extends object>(target: T, source: T): T {
  if (target === source) return target;
  if (Array.isArray(target) && Array.isArray(source)) {
    const old = new Map<unknown, unknown>(target.filter(isObject).map((x) => [keyOf(x), x]));
    const next = source.map((x) => {
      const had = isObject(x) ? old.get(keyOf(x)) : undefined;
      if (!isObject(had)) return x;
      old.delete(keyOf(x));
      return refill(had, x);
    });
    target.splice(0, target.length, ...next);
    return target;
  }
  const to = target as Record<string, unknown>, from = source as Record<string, unknown>;
  for (const k of Object.keys(to)) if (!(k in from)) delete to[k];
  for (const [k, v] of Object.entries(from)) {
    const had = to[k];
    to[k] = isObject(had) && isObject(v) && Array.isArray(had) === Array.isArray(v) ? refill(had, v) : v;
  }
  return target;
}
