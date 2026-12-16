export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** Structural equality: object keys in any order, arrays in order. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    if (a.length !== bb.length) return false;
    for (let i = 0; i < a.length; i++) if (!jsonEqual(a[i], bb[i])) return false;
    return true;
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const ak = Object.keys(ao).filter((k) => ao[k] !== undefined);
  const bk = Object.keys(bo).filter((k) => bo[k] !== undefined);
  if (ak.length !== bk.length) return false;
  for (const k of ak) {
    if (!(k in bo) || !jsonEqual(ao[k], bo[k])) return false;
  }
  return true;
}

/** JSON with keys sorted, like Swift's `.sortedKeys`, so a file's bytes only change when its content does. */
export function stableStringify(value: unknown, pretty = false): string {
  const sort = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v as object).sort()) {
        const x = (v as Record<string, unknown>)[k];
        if (x !== undefined) out[k] = sort(x);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(sort(value), null, pretty ? 2 : undefined);
}

export function isoTime(ms: number): string {
  return new Date(Math.floor(ms)).toISOString();
}

/** ISO 8601, with or without milliseconds. NaN when it isn't one. */
export function parseTime(text: unknown): number {
  if (typeof text !== 'string') return NaN;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(text)) return NaN;
  return Math.floor(Date.parse(text));
}
