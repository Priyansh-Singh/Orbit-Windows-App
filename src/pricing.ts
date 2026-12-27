// A rough price for tasks that aren't on Claude's list, from Gemini when that's allowed, so nobody has to wait to start.
// Claude looks at them later: when asked, or at 11 PM (docs/game.md).
import { gemini } from './gemini';
import { store } from './model/store';
import type { Action } from './game/rules';

const asked = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let rest = 0;

function title(id: string): { title: string; minutes: number } | undefined {
  const t = store.task(id);
  if (t) return { title: t.title, minutes: t.minutes };
  for (const l of store.data.lists) for (const i of l.items) if (i.id === id) return { title: i.title, minutes: i.minutes ?? 15 };
  return undefined;
}

async function look() {
  const client = gemini.client;
  if (!client || store.settings.geminiPoints !== 'yes' || busy || Date.now() < rest) return;
  const { unpriced, prices } = store.game;
  const todo = unpriced
    .filter((id) => prices[id].by === 'guess')
    .map((id) => ({ id, ...title(id)! }))
    .filter((t) => t.title && !asked.has(t.id + t.title))
    .slice(0, 12);
  if (!todo.length) return;
  busy = true;
  for (const t of todo) asked.add(t.id + t.title);
  try {
    const guide = store.data.game['guide/prices'];
    const found = await client.prices(todo, typeof guide === 'string' ? guide : '');
    const actions = found.map((p): Action => ({ do: 'price', id: todo[p.i].id, p: p.points, by: 'gemini', why: p.why, ...(p.whole ? { big: true } : {}) }));
    if (actions.length) store.play(...actions);
  } catch {
    // The guess stays, and Claude sorts it out later. Don't keep trying: the free requests are for planning.
    rest = Date.now() + 10 * 60_000;
  }
  busy = false;
  soon();
}

const soon = () => {
  clearTimeout(timer);
  timer = setTimeout(() => void look(), 1500);
};

export function startPricing() {
  store.subscribe(soon);
  gemini.subscribe(soon);
  soon();
}
