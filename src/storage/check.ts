// Checks values read from storage or a file, which may hold anything.

/** The usable part of a value, or undefined when there is none. */
export type Check = (v: unknown) => unknown;

type Obj = Record<string, unknown>;

const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export const text = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
export const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
export const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);

/** One of the values of a union; the record makes the compiler ask for every one of them. */
export function oneOf<T extends string>(values: Record<T, 1>): Check {
  return (v) => (typeof v === 'string' && Object.hasOwn(values, v) ? v : undefined);
}

export const nullable = (check: Check): Check => (v) => (v === null ? null : check(v));

/** An array without its bad entries. */
export const list = (item: Check): Check => (v) => (Array.isArray(v) ? v.map(item).filter((x) => x !== undefined) : undefined);

/** A record without its bad values. */
export const record = (value: Check): Check => (v) =>
  isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)]).filter(([, x]) => x !== undefined)) : undefined;

/**
 * `value` checked field by field against `defaults`: a missing or bad field takes its default.
 * A number, string, boolean or object field is checked by the type of its default; an array, a
 * record, a nullable or an optional field (no default) needs its check in `checks`. Fields the
 * defaults do not know stay.
 */
export function shape<T extends object>(defaults: T, value: unknown, checks: Record<string, Check> = {}): T {
  const from = isObject(value) ? value : {};
  const base = defaults as Obj;
  const out: Obj = { ...base, ...from };
  for (const key of new Set([...Object.keys(base), ...Object.keys(checks)])) {
    const def = base[key];
    const good = (checks[key] ?? byDefault(key, def))(from[key]);
    if (good !== undefined) out[key] = good;
    else if (def !== undefined) out[key] = def;
    else delete out[key];
  }
  return out as T;
}

function byDefault(key: string, def: unknown): Check {
  if (typeof def === 'string') return text;
  if (typeof def === 'number') return num;
  if (typeof def === 'boolean') return bool;
  if (isObject(def) && Object.keys(def).length) return (v) => shape(def, v);
  throw new Error(`no check for the stored field ${key}`);
}

/** An entry of an array or a record: dropped unless it is an object with good `required` fields. */
export function entry(defaults: object, required: string[], checks: Record<string, Check> = {}): Check {
  return (v) => {
    if (!isObject(v)) return undefined;
    const good = required.every((key) => (checks[key] ?? byDefault(key, (defaults as Obj)[key]))(v[key]) !== undefined);
    return good ? shape(defaults, v, checks) : undefined;
  };
}
