// The same rules for the iPhone app (JavaScriptCore) and the planner skill (node): everything goes in and out as JSON text.
import { listFor, match, pointsAt, roughPoints } from './match';
import { act, settle, suggestGoal, view, type Action, type Changes, type GameInput } from './rules';
import { nightSheet } from './sheet';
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
  const own: Record<string, object> = {};
  for (const [k, v] of Object.entries(game ? (JSON.parse(game) as Record<string, unknown>) : kept)) if (k.startsWith('type/') && v && typeof v === 'object') own[k.slice(5)] = v;
  const kind = match(title, listFor(own));
  if (!kind) return JSON.stringify({ p: roughPoints(minutes), by: 'guess', why: '', rough: true, big: false });
  return JSON.stringify({ p: pointsAt(kind, minutes), by: 'list', why: kind.why, rough: false, big: kind.growth === '!' && minutes >= 300 && !repeats, kind: kind.id, name: kind.name });
}

export function suggest(input: string, title: string): string {
  const data = JSON.parse(input) as GameInput;
  data.game = data.game ?? kept;
  return suggestGoal(data, title) ?? '';
}

/** Everything the game master needs to know about today, as text. */
export function sheet(input: string): string {
  return nightSheet(JSON.parse(input) as GameInput & Parameters<typeof nightSheet>[0]);
}

export const finds = JSON.stringify(FINDS);
export { act, settle, view };
