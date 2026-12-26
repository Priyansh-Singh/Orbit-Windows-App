// What happens between ticking something and finding it under Done. It stays where it is for a moment, so you see the tick
// and the list doesn't move under your mouse while you tick the next one. Then everything ticked since moves down together.
import { useEffect, useReducer, useRef } from 'preact/hooks';

const WAIT = 1000;
const LEAVE = 240;

export interface Settling {
  /** Ticked just now, so it hasn't moved yet. */
  held(id: string): boolean;
  /** The class for its movement: leaving its place, or just arrived under Done. */
  motion(id: string): '' | 'going' | 'arrived';
}

/** `ids` is everything that's ticked in the list called `scope`. */
export function useSettling(scope: string, ids: string[]): Settling {
  const [, draw] = useReducer((n: number, _: void) => n + 1, 0);
  const s = useRef({ scope: '', seen: new Set<string>(), held: new Set<string>(), arrived: new Set<string>(), leaving: false, last: 0 }).current;
  const now = new Set(ids);
  if (s.scope !== scope) Object.assign(s, { scope, seen: now, held: new Set(), arrived: new Set(), leaving: false });
  const fresh = ids.filter((id) => !s.seen.has(id));
  s.seen = now;
  if (fresh.length) {
    s.leaving = false;
    s.last = Date.now();
    for (const id of fresh) s.held.add(id);
  }
  // Unticked again before it moved.
  for (const id of [...s.held]) if (!now.has(id)) s.held.delete(id);

  const waiting = s.held.size > 0;
  useEffect(() => {
    if (!waiting) return;
    const go = setTimeout(() => ((s.leaving = true), draw()), WAIT);
    const land = setTimeout(() => {
      s.arrived = new Set(s.held);
      s.held.clear();
      s.leaving = false;
      draw();
      // Its arrival is shown once, not each time Done is folded open.
      setTimeout(() => s.arrived.clear(), 600);
    }, WAIT + LEAVE);
    return () => (clearTimeout(go), clearTimeout(land));
  }, [scope, waiting, s.last]);

  return {
    held: (id) => s.held.has(id),
    motion: (id) => (s.held.has(id) ? (s.leaving ? 'going' : '') : s.arrived.has(id) ? 'arrived' : ''),
  };
}
