// The same rules for the iPhone app (JavaScriptCore) and the planner skill (node): everything goes in and out as JSON text.
import { sameAs } from './match';
import { act, Book, freshWord, priceOf, settle, suggestGoal, view, type Action, type Changes, type GameInput } from './rules';
import { barsFor, nightSheet, type SheetInput } from './sheet';
import { FINDS } from './worldNames';

let kept: Record<string, unknown> = {};

const apply = (game: Record<string, unknown>, changes: Changes) => {
  for (const [k, v] of Object.entries(changes)) if (v === null) delete game[k]; else game[k] = v;
};

/** Hands over the game's records. They stay here until they're loaded again, so they don't travel with every call. */
export function load(game: string): void {
  kept = JSON.parse(game) as Record<string, unknown>;
}

/** Does something (or nothing), settles the records, and says what changed and how everything looks now. */
export function run(input: string, action = ''): string {
  const data = JSON.parse(input) as GameInput;
  data.game = data.game ?? kept;
  const changes: Changes = {};
  const steps = action ? ([] as Action[]).concat(JSON.parse(action) as Action | Action[]) : [];
  for (const step of steps) {
    const c = act(data, step);
    Object.assign(changes, c);
    apply(data.game, c);
  }
  const c = settle(data);
  Object.assign(changes, c);
  apply(data.game, c);
  return JSON.stringify({ changes, view: view(data) });
}

/** What a title is worth before it's a task, for the add page. */
export function price(title: string, minutes: number, repeats = false, game = ''): string {
  return JSON.stringify(priceOf(game ? (JSON.parse(game) as Record<string, unknown>) : kept, title, minutes, repeats));
}

export function suggest(input: string, title: string): string {
  const data = JSON.parse(input) as GameInput;
  data.game = data.game ?? kept;
  return suggestGoal(data, title) ?? '';
}

/** The records as the app would have them now, for a repository whose devices haven't caught up yet. */
function upToDate<T extends GameInput>(input: string): T {
  const data = JSON.parse(input) as T;
  data.game = { ...(data.game ?? kept) };
  apply(data.game, settle(data));
  return data;
}

/** Everything the game master needs to know about today, as text. */
export function sheet(input: string): string {
  const game = (JSON.parse(input) as GameInput).game ?? kept;
  return nightSheet({ ...upToDate<SheetInput>(input), fresh: !Object.keys(game).some((k) => k.startsWith('game/start/')) });
}

/** The whole price list, his own prices included: id -> name, points, minutes, why. */
export function kinds(input: string): string {
  const game = (JSON.parse(input) as GameInput).game ?? kept;
  return JSON.stringify(Object.fromEntries(new Book({ today: '', tasks: [], status: {}, lists: [], moods: {}, game }).index.kinds.map((k) => [k.id, { name: k.name, points: k.points, minutes: k.minutes, why: k.why }])));
}

/** The words a price belongs to: the same for "Study physics" and "studying Physics!". */
export const same = (title: string): string => sameAs(title);

/** The bar the app would pick for a day, and the lowest and highest one it allows. */
export const bars = (input: string, day: string): string => JSON.stringify(barsFor(upToDate(input), day));

/** A word for a new planet, so it's unlike any other. */
export const word = (title: string, game = ''): string => freshWord(game ? (JSON.parse(game) as Record<string, unknown>) : kept, title);

export const finds = JSON.stringify(FINDS);
export { act, settle, view };
