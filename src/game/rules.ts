// The rules of the game: what a task pays, what makes a good day, when a probe comes, and how far a planet has grown.
// Everything is worked out from Orbit's data plus the game's own records, so two devices with the same records always agree.
// The records and the rules are written down in docs/game.md. The iPhone app runs this same file (built as game.js).
import { goodPoints, listFor, match, pointsAt, roughPoints, sameAs, words, type OwnKind } from './match';
import { worldOf } from './worldNames';

export type Rec = Record<string, unknown>;
/** Records to write. `null` takes one away. */
export type Changes = Record<string, unknown>;

export interface TaskLike {
  id: string;
  title: string;
  minutes: number;
  repeatDays: number[];
  date?: string;
  startDate?: string;
  endDate?: string;
  excludedDates?: string[];
}
export interface ItemLike {
  id: string;
  title: string;
  minutes?: number;
  done?: boolean;
  doneAt?: string;
}
/** The parts of the app's data that the game looks at. */
export interface GameInput {
  today: string;
  tasks: TaskLike[];
  status: Record<string, Record<string, string>>;
  lists: { items: ItemLike[] }[];
  moods: Record<string, { mood: number }>;
  game: Record<string, unknown>;
  /** When only recent days are sent along, the first of them. Older days are left as they are. */
  from?: string;
  /** Something was ticked off just now, at this many minutes after midnight. */
  now?: number;
}

const RECORDS = new Set(['game', 'type', 'price', 'earn', 'bar', 'cut', 'more', 'goal', 'end', 'far', 'link', 'tally', 'level', 'stage', 'probe', 'seen', 'rest', 'note', 'idea', 'moved', 'guide', 'block', 'time']);
export const isGameKey = (key: string): boolean => RECORDS.has(key.slice(0, Math.max(0, key.indexOf('/'))));

// MARK: Days

const DAY = 86_400_000;
const at = (key: string) => Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10));
export const plusDays = (key: string, n: number): string => new Date(at(key) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string): number => Math.round((at(b) - at(a)) / DAY);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** The Monday of that day's week. */
export const weekOf = (key: string): string => plusDays(key, -((new Date(at(key)).getUTCDay() + 6) % 7));
const localDay = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const rec = (v: unknown): Rec | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : undefined);
const between = (lo: number, n: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => k in b && same((a as Rec)[k], (b as Rec)[k]));
}

// MARK: The numbers

/** Good days that each level takes. After these, five each. */
export const FIRST_LEVELS = [0.5, 1, 2, 3];
export const LEVEL = 5;
export const levelNeeds = (n: number): number => FIRST_LEVELS[n - 1] ?? LEVEL;
/** One day counts for a day and a half at most. */
export const TOP_DAY = 1.5;
export const FIRST_THING = 2;
const LOW = 0.33;
const HIGH = 1.33;
/** The bar aims at about seven good days out of ten. */
const AIM = 0.7;
const STEP = 0.06;
/** A one-off of at least this long can fill a whole day. */
export const BIG_DAY = 300;
export const QUIET_AFTER = 7;
/** How many at once. A planet's own big steps count apart from other moons. */
export const LIMITS = { planets: 2, moons: 3, steps: 8, comets: 3 };
/** Where each stage starts, on the drawing's own scale from 0 to 100. */
const STAGE_AT = [0, 12, 25, 38, 52, 65, 79, 94, 100];

// MARK: What a task is worth

export interface Price {
  p: number;
  by: 'claude' | 'you' | 'list' | 'gemini' | 'guess';
  why: string;
  /** Nobody who knows better has looked at it yet. */
  rough: boolean;
  /** Fills the whole day: a good day and a half by itself. */
  big: boolean;
  /** Which kind of task it is, if it's on the list. */
  kind?: string;
  /** It could fill a day, but isn't planned that long. */
  couldFill?: boolean;
}

interface Earn {
  id: string;
  p: number;
  n: string;
  m: number;
  k?: string;
  r?: boolean;
  b?: boolean;
  f?: number;
  s?: number;
  g?: string;
  said?: string;
  /** When it was ticked, in minutes after midnight. */
  t?: number;
  rec: Rec;
}

/** The game's records, sorted out by what they are. */
class Book {
  by: Record<string, Map<string, unknown>> = {};
  earns = new Map<string, Map<string, Earn>>();
  index;

  constructor(public input: GameInput) {
    for (const [key, value] of Object.entries(input.game)) this.put(key, value);
    const own: Record<string, OwnKind> = {};
    for (const [id, v] of this.all('type')) if (rec(v)) own[id] = v as OwnKind;
    this.index = listFor(own);
  }

  put(key: string, value: unknown) {
    const cut = key.indexOf('/');
    if (cut < 0) return;
    const kind = key.slice(0, cut);
    const id = key.slice(cut + 1);
    if (kind === 'earn') return this.earn(id, value);
    const map = (this.by[kind] ??= new Map());
    if (value === null || value === undefined) map.delete(id);
    else map.set(id, value);
  }

  private earn(id: string, value: unknown) {
    const [day, task] = [id.slice(0, 10), id.slice(11)];
    const o = rec(value);
    const list = this.earns.get(day) ?? this.earns.set(day, new Map()).get(day)!;
    const p = o && num(o.p);
    if (!o || p === undefined || p < 0 || !isDay(day)) return void list.delete(task);
    const e: Earn = { id: task, p: Math.min(10, Math.round(p)), n: text(o.n), m: num(o.m) ?? 0, rec: o };
    if (o.k) e.k = text(o.k);
    if (o.r) e.r = true;
    if (o.b) e.b = true;
    if (num(o.f)) e.f = num(o.f);
    if (num(o.s) !== undefined) e.s = between(0, num(o.s)!, 1);
    if (o.g) e.g = text(o.g);
    if (o.said) e.said = text(o.said);
    if (num(o.t) !== undefined) e.t = num(o.t);
    list.set(task, e);
  }

  all(kind: string): Map<string, unknown> {
    return this.by[kind] ?? new Map();
  }
  get(kind: string, id: string): Rec | undefined {
    return rec(this.all(kind).get(id));
  }
  has(kind: string, id: string): boolean {
    return this.all(kind).has(id);
  }

  /** The first day of the game. Two devices that both started it agree on the earlier one. */
  get start(): string | undefined {
    let first: string | undefined;
    for (const id of this.all('game').keys()) if (id.startsWith('start/') && isDay(id.slice(6)) && (!first || id.slice(6) < first)) first = id.slice(6);
    return first;
  }

  price(t: { id: string; title: string; minutes: number; repeats: boolean }): Price {
    const kind = match(t.title, this.index);
    const long = t.minutes >= BIG_DAY && !t.repeats;
    const o = this.get('price', t.id);
    const p = o && goodPoints(o.p);
    // A price belongs to the words and the length it was given for.
    if (o && p && (o.t === undefined || o.t === sameAs(t.title)) && (num(o.m) === undefined || Math.abs(num(o.m)! - t.minutes) <= Math.max(5, num(o.m)! * 0.25))) {
      const by = o.by === 'claude' || o.by === 'you' ? o.by : 'gemini';
      return { p, by, why: text(o.why), rough: by === 'gemini', big: !!o.big && long, ...(kind ? { kind: kind.id } : {}), ...(kind?.growth === '!' && !t.repeats && !long ? { couldFill: true } : {}) };
    }
    // Something that keeps getting put off is harder than it looks.
    const extra = (num(this.all('moved').get(t.id)) ?? 0) >= 3 ? 1 : 0;
    if (kind) return { p: Math.min(10, pointsAt(kind, t.minutes) + extra), by: 'list', why: kind.why, rough: false, big: kind.growth === '!' && long, kind: kind.id, ...(kind.growth === '!' && !t.repeats && !long ? { couldFill: true } : {}) };
    return { p: Math.min(10, roughPoints(t.minutes) + extra), by: 'guess', why: '', rough: true, big: false };
  }

  /** What a day paid: every task, half for doing the same thing again, and two for getting started. */
  points(day: string): { points: number; count: number; big: boolean } {
    const list = [...(this.earns.get(day)?.values() ?? [])].filter((e) => e.p > 0).sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1));
    const seen = new Set<string>();
    let points = list.length ? FIRST_THING : 0;
    for (const e of list) {
      points += e.n && seen.has(e.n) ? Math.ceil(e.p / 2) : e.p;
      if (e.n) seen.add(e.n);
    }
    return { points, count: list.length, big: list.some((e) => e.b && e.s === undefined) };
  }

  /** Days on a break from that day until today. */
  rested(since: string): number {
    if (!this.all('rest').size) return 0;
    let n = 0;
    for (let d = since, i = 0; d < this.input.today && i < 2000; d = plusDays(d, 1), i++) if (this.resting(d)) n++;
    return n;
  }

  resting(day: string): boolean {
    for (const [from, v] of this.all('rest')) {
      const to = rec(v)?.to;
      if (isDay(from) && day >= from && (!isDay(to) || day <= to)) return true;
    }
    return false;
  }
}

const itemMinutes = (i: ItemLike) => (i.minutes && i.minutes > 0 ? i.minutes : 15);

// MARK: Days, bars and levels

export interface DayView {
  day: string;
  points: number;
  count: number;
  bar: number;
  /** How much of a good day it was: 0 to 1.5. */
  gain: number;
  big: boolean;
  mode: 'rough' | 'normal' | 'push';
  resting: boolean;
}

function replay(book: Book, until: string): DayView[] {
  const { start } = book;
  const out: DayView[] = [];
  if (!start || start > until) return out;
  const recent: { day: string; points: number }[] = [];
  let fair = 0.8;
  let last = 1;
  let pushes = 0;
  let after = false;
  for (let day = start, n = 0; day <= until && n < 4000; day = plusDays(day, 1), n++) {
    const { points, count, big } = book.points(day);
    while (recent.length && daysBetween(recent[0].day, day) > 28) recent.shift();
    const normal = recent.length < 3 ? 8 : recent.reduce((s, r) => s + r.points, 0) / recent.length;
    const base = normal * fair;
    const set = book.get('bar', day);
    const asked = set && num(set.p);
    // Without a word from Claude, the bar follows how the last days went, and a low mood lowers it.
    const mood = book.input.moods[plusDays(day, -1)]?.mood;
    let share = asked && asked > 0 ? asked / base : between(0.4, last, 1.1) * (mood !== undefined && mood <= 1 ? 0.75 : 1);
    if (pushes >= 2) share = Math.min(1, share);
    if (after) share = LOW;
    share = between(LOW, share, HIGH);
    let bar = Math.max(3, Math.round(base * share));
    if (book.has('cut', day)) bar = Math.max(2, Math.round((bar * 2) / 3));
    const gain = big ? TOP_DAY : Math.min(TOP_DAY, points / bar);
    const mode = share > 1.1 ? 'push' : share < 0.7 ? 'rough' : 'normal';
    out.push({ day, points, count, bar, gain, big, mode, resting: book.resting(day) });
    pushes = mode === 'push' ? pushes + 1 : 0;
    after = big;
    if (count && !big) {
      const won = points >= bar;
      fair = between(0.35, fair * Math.exp(STEP * (won ? 1 - AIM : -AIM)), 1.6);
      last = 0.5 * last + 0.5 * Math.min(1.3, points / normal);
      recent.push({ day, points });
    } else if (!big && !book.resting(day)) last = 0.7 * last + 0.15;
  }
  return out;
}

/** Half a good day for each short goal, for three a week at most. */
function cometDays(book: Book, today: string): number {
  const weeks = new Map<string, number>();
  for (const [id, v] of book.all('end')) {
    const o = rec(v);
    if (o?.how !== 'done' || !isDay(o.day) || o.day > today || book.get('goal', id)?.kind !== 'comet') continue;
    const w = weekOf(o.day);
    weeks.set(w, Math.min(LIMITS.comets, (weeks.get(w) ?? 0) + 1));
  }
  return [...weeks.values()].reduce((s, n) => s + n * 0.5, 0);
}

function levelFor(sum: number): number {
  let n = 0;
  let need = levelNeeds(1);
  while (sum + 1e-9 >= need && n < 2000) {
    n++;
    need += levelNeeds(n + 1);
  }
  return n;
}
const reachedAt = (n: number) => Array.from({ length: n }, (_, i) => levelNeeds(i + 1)).reduce((a, b) => a + b, 0);
const topLevel = (book: Book) => [...book.all('level').keys()].reduce((m, k) => Math.max(m, /^\d+$/.test(k) ? +k : 0), 0);

// MARK: Goals

export interface GoalView {
  id: string;
  title: string;
  emoji: string;
  kind: 'planet' | 'moon' | 'comet';
  measure: 'finish' | 'count' | 'habit';
  made: string;
  due?: string;
  state: 'on' | 'done' | 'asleep' | 'flown';
  ended?: string;
  /** 0 to 100. */
  progress: number;
  /** Who said how far it is, and why. Missing when nobody has yet. */
  judged?: { by: string; why: string; day: string };
  /** Hours put in so far, hours left at your real speed, and when that would be. */
  hours: number;
  left?: number;
  from?: string;
  to?: string;
  late: boolean;
  /** Days on which something was done for it. */
  worked: number;
  last?: string;
  /** For something you count: 3 of 12 books, or good weeks. */
  count?: number;
  target?: number;
  unit?: string;
  per?: number;
  of?: string;
  share?: number;
  tasks: string[];
}

export interface Find {
  k: string;
  d: number[];
  n: number;
  s: number;
  a: number;
  p?: string;
  z?: number;
  at: number;
  /** When it was found, and what that week was about. */
  day: string;
  from?: string;
}

export interface PlanetView extends GoalView {
  word: string;
  name: string;
  world: string;
  /** Nobody knows what it is until First water. */
  secret: boolean;
  /** 1 (Dust) to 8 (Finished). */
  stage: number;
  stages: string[];
  /** What brings the next stage. */
  next: string;
  /** How far the drawing is, 0 to 100. */
  grown: number;
  quiet: boolean;
  finds: Find[];
  moons: string[];
}

const stageOf = (progress: number, worked: number, done: boolean): number =>
  done ? 8 : progress >= 70 ? 7 : progress >= 45 ? 6 : progress >= 25 ? 5 : progress >= 10 || worked >= 10 ? 4 : worked >= 5 ? 3 : worked >= 2 ? 2 : 1;

function goalViews(book: Book): Map<string, GoalView> {
  const { today } = book.input;
  const out = new Map<string, GoalView>();
  const goals = [...book.all('goal')].filter(([, v]) => rec(v) && text(rec(v)!.title)) as [string, Rec][];
  const parent = new Map(goals.map(([id, g]) => [id, text(g.of)]));
  const linked = new Map<string, string[]>();
  for (const [task, goal] of book.all('link')) if (typeof goal === 'string') (linked.get(goal) ?? linked.set(goal, []).get(goal)!).push(task);
  const known = new Map(book.input.tasks.map((t) => [t.id, t]));

  // What was put into each goal. Work on a moon is work on its planet too.
  const work = new Map<string, { days: Set<string>; minutes: number; recent: number }>();
  for (const [day, list] of book.earns) for (const e of list.values()) {
    if (!e.g || e.p <= 0) continue;
    for (const id of new Set([e.g, parent.get(e.g) || e.g])) {
      const w = work.get(id) ?? work.set(id, { days: new Set(), minutes: 0, recent: 0 }).get(id)!;
      // The timer knows how long it really took. Otherwise it's the plan.
      const m = num(book.all('time').get(`${day}|${e.id}`)) ?? e.m * (e.s ?? 1);
      w.days.add(day);
      w.minutes += m;
      if (daysBetween(day, today) < 28) w.recent += m;
    }
  }

  const make = (id: string, g: Rec): GoalView => {
    const end = book.get('end', id);
    const state = (['done', 'asleep', 'flown'].includes(text(end?.how)) ? end!.how : 'on') as GoalView['state'];
    const w = work.get(id) ?? { days: new Set<string>(), minutes: 0, recent: 0 };
    const kind = (['moon', 'comet'].includes(text(g.kind)) ? g.kind : 'planet') as GoalView['kind'];
    const measure = (['count', 'habit'].includes(text(g.measure)) ? g.measure : 'finish') as GoalView['measure'];
    const made = isDay(g.made) ? g.made : today;
    const view: GoalView = {
      id, title: text(g.title), emoji: text(g.emoji) || '🪐', kind, measure, made, state, progress: 0,
      hours: Math.round(w.minutes / 6) / 10, late: false, worked: w.days.size, tasks: (linked.get(id) ?? []).filter((t) => known.has(t)),
    };
    // A break moves the date by as many days as it took.
    if (isDay(g.due)) view.due = plusDays(g.due, book.rested(isDay(g.dueSet) ? g.dueSet : made));
    if (isDay(end?.day)) view.ended = end!.day as string;
    if (text(g.of)) view.of = text(g.of);
    if (num(g.share)) view.share = num(g.share);
    const last = [...w.days].filter((d) => d <= today).sort().pop();
    if (last) view.last = last;
    const target = Math.max(1, Math.round(num(g.target) ?? 1));
    const said = book.get('far', id);
    if (kind === 'comet') {
      // A comet is for one week: do it a few times before Sunday night.
      const to = view.due ?? plusDays(weekOf(made), 6);
      view.due = to;
      let n = 0;
      for (const [day, list] of book.earns) if (day >= made && day <= to) for (const e of list.values()) if (e.g === id && e.s === undefined) n++;
      view.count = Math.min(target, n + tallies(book, id));
      view.target = target;
      view.progress = (view.count / target) * 100;
    } else if (measure === 'count') {
      view.count = tallies(book, id);
      view.target = target;
      if (text(g.unit)) view.unit = text(g.unit);
      view.progress = (view.count / target) * 100;
    } else if (measure === 'habit') {
      const per = between(1, Math.round(num(g.per) ?? 3), 7);
      const weeks = new Map<string, number>();
      for (const d of w.days) if (d >= made) weeks.set(weekOf(d), (weeks.get(weekOf(d)) ?? 0) + 1);
      view.per = per;
      view.count = [...weeks.values()].filter((n) => n >= per).length;
      view.target = target;
      view.unit = 'good weeks';
      view.progress = (view.count / target) * 100;
    } else if (said && num(said.done) !== undefined) {
      view.progress = num(said.done)!;
    }
    if (said && num(said.done) !== undefined) view.judged = { by: text(said.by) || 'claude', why: text(said.why), day: isDay(said.day) ? said.day : made };
    if (state === 'done') view.progress = 100;
    view.progress = between(0, view.progress, 100);
    return view;
  };
  for (const [id, g] of goals) out.set(id, make(id, g));

  // A planet with moons is as far as they are, each by its share.
  for (const v of out.values()) {
    if (v.kind !== 'planet') continue;
    const moons = [...out.values()].filter((m) => m.kind === 'moon' && m.of === v.id && m.state !== 'asleep' && m.share);
    if (v.measure === 'finish' && moons.length && v.state !== 'done' && v.judged?.by !== 'you') {
      const total = Math.max(100, moons.reduce((s, m) => s + m.share!, 0));
      v.progress = between(0, moons.reduce((s, m) => s + (m.share! * m.progress) / 100, 0) * (100 / total), 100);
    }
  }
  for (const v of out.values()) {
    const said = book.get('far', v.id);
    const w = work.get(v.id);
    const fresh = said && isDay(said.day) && daysBetween(said.day, today) <= 10;
    if (v.state === 'on' && v.kind !== 'comet') {
      const left = fresh && num(said!.left) !== undefined ? num(said!.left)! : v.progress >= 5 && v.hours >= 2 ? (v.hours * (100 - v.progress)) / v.progress : undefined;
      if (left !== undefined) {
        v.left = left >= 20 ? Math.round(left / 5) * 5 : Math.round(left);
        const weeks = Math.min(4, Math.max(1, (daysBetween(v.made, today) + 1) / 7));
        const pace = (w?.recent ?? 0) / 60 / weeks;
        if (fresh && isDay(said!.from) && isDay(said!.to)) [v.from, v.to] = [said!.from as string, said!.to as string];
        else if (pace > 0.2) {
          const days = (left / pace) * 7;
          // The less is done, the less anyone can know about the rest.
          const wide = 0.15 + 0.45 * (1 - v.progress / 100);
          if (days < 3650) [v.from, v.to] = [plusDays(today, Math.max(1, Math.round(days * (1 - wide * 0.6)))), plusDays(today, Math.max(2, Math.round(days * (1 + wide))))];
        }
        v.late = !!(v.due && v.from && v.from > v.due);
      }
    }
    v.progress = Math.round(v.progress);
  }
  return out;
}

const tallies = (book: Book, goal: string) => [...book.all('tally').keys()].filter((k) => k.startsWith(goal + '/')).length;

/** The highest stage a planet has reached. It never goes back. */
const stageReached = (book: Book, id: string): number => [...book.all('stage').keys()].reduce((m, k) => (k.startsWith(id + '/') ? Math.max(m, +k.slice(id.length + 1) || 0) : m), 1);

function planetView(book: Book, v: GoalView): PlanetView {
  const { today } = book.input;
  const word = text(book.get('goal', v.id)?.word) || v.title;
  const w = worldOf(word);
  const now = stageOf(v.progress, v.worked, v.state === 'done');
  const stage = Math.max(now, stageReached(book, v.id));
  const part = [v.worked / 2, (v.worked - 2) / 3, Math.max((v.worked - 5) / 5, v.progress / 10), v.progress / 25, (v.progress - 25) / 20, (v.progress - 45) / 25, (v.progress - 70) / 30, 1][stage - 1];
  const grown = stage === 8 ? 100 : STAGE_AT[stage - 1] + (STAGE_AT[stage] - STAGE_AT[stage - 1]) * 0.92 * (now < stage ? 0 : between(0, part, 1));
  const days = (n: number) => `${n - v.worked} more ${n - v.worked === 1 ? 'day' : 'days'} of work`;
  const next = [days(2), days(5), `at 10%, or after ${days(10)}`, 'at 25%', 'at 45%', 'at 70%', 'when you say it’s done', ''][stage - 1];
  // Quiet: a week without work on it. Days off don't count.
  let idle = 0;
  const since = [v.last, v.made, text(book.get('goal', v.id)?.woke)].filter(isDay).sort().pop()!;
  for (let d = plusDays(since, 1); d <= today && idle < QUIET_AFTER; d = plusDays(d, 1)) if (!book.resting(d)) idle++;
  const finds: Find[] = [];
  for (const [, v2] of [...book.all('probe')].sort(([a, x], [b, y]) => (num(rec(x)?.at) ?? 0) - (num(rec(y)?.at) ?? 0) || (a < b ? -1 : 1))) {
    const o = rec(v2);
    if (!o || o.g !== v.id || !text(o.k) || !Array.isArray(o.d)) continue;
    const old = finds.find((f) => f.k === o.k);
    const day = isDay(o.day) ? o.day : today;
    if (old) {
      old.n = Math.min(3, old.n + 1);
      old.at = num(o.at) ?? old.at;
      old.day = day;
      if (text(o.from)) old.from = text(o.from);
    } else finds.push({ k: text(o.k), d: (o.d as unknown[]).map((x) => num(x) ?? 0), n: 1, s: num(o.s) ?? 1, a: num(o.a) ?? 0, ...(o.p ? { p: text(o.p) } : {}), ...(num(o.z) !== undefined ? { z: num(o.z) } : {}), at: num(o.at) ?? 0, day, ...(text(o.from) ? { from: text(o.from) } : {}) });
  }
  return {
    ...v, word, name: w.name, world: w.world, secret: stage < 4, stage, stages: w.stages, next, grown: Math.round(grown * 10) / 10,
    quiet: v.state === 'on' && !book.resting(today) && idle >= QUIET_AFTER, finds, moons: [],
  };
}

// MARK: Keeping the records straight

/**
 * Writes down what follows from the rest: points for what's ticked, levels, stages and finished comets.
 * Two devices always come to the same answer, and running it again changes nothing.
 */
export function settle(input: GameInput): Changes {
  const book = new Book(input);
  const out: Changes = {};
  const put = (key: string, value: unknown) => {
    const cut = key.indexOf('/');
    const old = key.startsWith('earn/') ? book.earns.get(key.slice(5, 15))?.get(key.slice(16))?.rec : book.all(key.slice(0, cut)).get(key.slice(cut + 1));
    if (value === null ? old === undefined : same(old, value)) return;
    out[key] = value;
    book.put(key, value);
  };
  const { today } = input;
  if (!book.start) put(`game/start/${today}`, true);
  const start = book.start!;

  // Points for everything that's ticked.
  const tasks = new Map(input.tasks.map((t) => [t.id, t]));
  const goalOf = (id: string) => (typeof book.all('link').get(id) === 'string' ? (book.all('link').get(id) as string) : '');
  const pay = (day: string, id: string, title: string, minutes: number, repeats: boolean) => {
    const old = book.earns.get(day)?.get(id);
    const goal = goalOf(id);
    // Most things were paid long ago and never change again.
    if (old && old.s === undefined && !old.r && !(goal && goal !== old.g) && (old.b || !book.get('price', id)?.big)) return;
    const price = book.price({ id, title, minutes, repeats });
    const extra = old?.f === 1 ? 1 : 0;
    const value: Rec = { ...(old?.rec ?? {}), n: old?.n || sameAs(title) };
    delete value.s;
    if (!old || old.s !== undefined) Object.assign(value, { p: Math.max(old?.p ?? 0, price.p), m: minutes });
    // A rough price that turned out too low is made up for. One that was too high stays.
    else if (old.r && !price.rough) value.p = Math.max(old.p, Math.min(10, price.p + extra));
    if (price.kind && !old) value.k = price.kind;
    if (!old && day === today && num(input.now) !== undefined) value.t = input.now;
    if (price.rough && (!old || old.r)) value.r = true;
    else delete value.r;
    if (price.big && (!old || old.r || old.s !== undefined || price.by === 'claude')) value.b = true;
    if (goal && (!old?.g || daysBetween(day, today) <= 7)) value.g = goal;
    put(`earn/${day}|${id}`, value);
  };
  const since = input.from && input.from > start ? input.from : start;
  for (const [day, entries] of Object.entries(input.status)) {
    if (!isDay(day) || day < since) continue;
    for (const [id, state] of Object.entries(entries)) {
      const t = tasks.get(id);
      if (state === 'done' && t) pay(day, id, t.title, t.minutes, t.repeatDays.length > 0);
    }
  }
  const items = new Map<string, string>();
  for (const l of input.lists) for (const i of l.items) {
    const day = i.done && i.doneAt ? localDay(i.doneAt) : '';
    items.set(i.id, day);
    if (day && day >= since) pay(day, i.id, i.title, itemMinutes(i), false);
  }
  // Unticked again: its points go too. Work on something unfinished stays.
  for (const [day, list] of [...book.earns]) for (const e of day >= since ? [...list.values()] : []) {
    if (e.s !== undefined || e.id === 'challenge') continue;
    if (tasks.has(e.id) ? input.status[day]?.[e.id] !== 'done' : items.has(e.id) && items.get(e.id) !== day) put(`earn/${day}|${e.id}`, null);
  }

  // Short goals that are done, or whose week is over.
  const goals = goalViews(book);
  for (const v of goals.values()) {
    if (v.kind !== 'comet' || v.state !== 'on') continue;
    if (v.count! >= v.target!) put(`end/${v.id}`, { how: 'done', day: v.last && v.last <= today ? v.last : today });
    else if (v.due! < today) put(`end/${v.id}`, { how: 'flown', day: v.due });
  }

  // Levels and stages, once reached, stay.
  const days = replay(book, today);
  const top = levelFor(days.reduce((s, d) => s + d.gain, 0) + cometDays(book, today));
  for (let n = topLevel(book) + 1; n <= top; n++) put(`level/${n}`, today);
  for (const v of goals.values()) {
    if (v.kind !== 'planet') continue;
    const now = stageOf(v.progress, v.worked, v.state === 'done');
    for (let n = stageReached(book, v.id) + 1; n <= now; n++) put(`stage/${v.id}/${n}`, today);
  }
  return out;
}

// MARK: Everything the screens show

export interface Idea {
  id: string;
  say: string;
  state?: 'taken' | 'skipped';
  add?: Rec;
  change?: Rec;
}
export interface CheckIn {
  day: string;
  text: string;
  kind: string;
  ideas: Idea[];
}
export interface TodayView extends DayView {
  why: string;
  by: 'claude' | 'app';
  cut: boolean;
  more: boolean;
  small?: { say: string; task?: string };
  challenge?: { say: string; p: number; task?: string; done: boolean };
}
export interface News {
  key: string;
  type: 'level' | 'stage' | 'done';
  n?: number;
  goal?: string;
}
export interface GameView {
  start: string;
  today: TodayView;
  /** The last 28 days, oldest first. */
  days: DayView[];
  level: { n: number; have: number; need: number };
  /** Probes waiting to be sent. */
  probes: string[];
  planets: PlanetView[];
  moons: GoalView[];
  comets: GoalView[];
  prices: Record<string, Price>;
  /** What each finished task paid, by "<day>|<task>". The last 28 days. */
  paid: Record<string, { p: number; felt?: number; part?: number; half?: boolean; big?: boolean }>;
  /** Upcoming things that only have a rough price. */
  unpriced: string[];
  checkIn?: CheckIn;
  news: News[];
  rest?: { from: string; to?: string };
}

export function view(input: GameInput): GameView {
  const book = new Book(input);
  const { today } = input;
  const days = replay(book, today);
  const now = days[days.length - 1] ?? { day: today, points: 0, count: 0, bar: 6, gain: 0, big: false, mode: 'normal' as const, resting: false };
  const set = book.get('bar', today);
  const small = rec(set?.small);
  const dare = rec(set?.challenge);
  const first = book.start ?? today;

  const prices: Record<string, Price> = {};
  const unpriced: string[] = [];
  for (const t of input.tasks) {
    const repeats = t.repeatDays.length > 0;
    if (repeats ? t.endDate && t.endDate < plusDays(today, -28) : (t.date ?? today) < plusDays(today, -28)) continue;
    const p = (prices[t.id] = book.price({ id: t.id, title: t.title, minutes: t.minutes, repeats }));
    const open = repeats ? !t.endDate || t.endDate >= today : (t.date ?? '') >= today && input.status[t.date!]?.[t.id] === undefined;
    if (p.rough && open) unpriced.push(t.id);
  }
  for (const l of input.lists) for (const i of l.items) {
    if (i.done && i.doneAt && localDay(i.doneAt) < plusDays(today, -28)) continue;
    const p = (prices[i.id] = book.price({ id: i.id, title: i.title, minutes: itemMinutes(i), repeats: false }));
    if (p.rough && !i.done) unpriced.push(i.id);
  }

  const paid: GameView['paid'] = {};
  for (const d of days.slice(-28)) {
    const seen = new Set<string>();
    for (const e of [...(book.earns.get(d.day)?.values() ?? [])].sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1))) {
      const half = !!e.n && seen.has(e.n);
      if (e.n) seen.add(e.n);
      paid[`${d.day}|${e.id}`] = { p: half ? Math.ceil(e.p / 2) : e.p, ...(e.f ? { felt: e.f } : {}), ...(e.s !== undefined ? { part: e.s } : {}), ...(half ? { half } : {}), ...(e.b ? { big: true } : {}) };
    }
  }

  const goals = goalViews(book);
  const order = (a: GoalView, b: GoalView) => (a.made < b.made ? -1 : a.made > b.made ? 1 : a.id < b.id ? -1 : 1);
  const planets = [...goals.values()].filter((v) => v.kind === 'planet').sort(order).map((v) => planetView(book, v));
  const moons = [...goals.values()].filter((v) => v.kind === 'moon').sort(order);
  for (const p of planets) p.moons = moons.filter((m) => m.of === p.id).map((m) => m.id);

  const top = topLevel(book);
  const sum = days.reduce((s, d) => s + d.gain, 0) + cometDays(book, today);
  const need = levelNeeds(top + 1);
  const have = between(0, sum - reachedAt(top), need);

  const probes: string[] = [];
  for (let n = 1; n <= top; n++) if (!book.has('probe', `L${n}`)) probes.push(`L${n}`);
  for (const v of goals.values()) {
    if (v.state !== 'done') continue;
    if (v.kind === 'moon' && !book.has('probe', `M${v.id}`)) probes.push(`M${v.id}`);
    if (v.kind === 'planet') for (const i of [1, 2, 3]) if (!book.has('probe', `P${v.id}-${i}`)) probes.push(`P${v.id}-${i}`);
  }

  const news: News[] = [];
  for (let n = 1; n <= top; n++) if (!book.has('seen', `level/${n}`)) news.push({ key: `level/${n}`, type: 'level', n });
  for (const p of planets) for (let n = 2; n <= p.stage; n++) if (book.has('stage', `${p.id}/${n}`) && !book.has('seen', `stage/${p.id}/${n}`)) news.push({ key: `stage/${p.id}/${n}`, type: 'stage', n, goal: p.id });
  for (const v of goals.values()) if (v.kind !== 'planet' && v.state === 'done' && !book.has('seen', `end/${v.id}`)) news.push({ key: `end/${v.id}`, type: 'done', goal: v.id });

  const out: GameView = {
    start: first, days: days.slice(-28), level: { n: top, have: Math.round(have * 100) / 100, need }, probes, planets, moons, comets: [...goals.values()].filter((v) => v.kind === 'comet').sort(order), prices, paid, unpriced, news,
    today: {
      ...now, why: text(set?.why), by: set && num(set.p) ? 'claude' : 'app', cut: book.has('cut', today), more: book.has('more', today),
      ...(small && text(small.say) ? { small: { say: text(small.say), ...(text(small.task) ? { task: text(small.task) } : {}) } } : {}),
      ...(dare && text(dare.say) ? { challenge: { say: text(dare.say), p: between(1, Math.round(num(dare.p) ?? 3), 5), ...(text(dare.task) ? { task: text(dare.task) } : {}), done: !!book.earns.get(today)?.has('challenge') } } : {}),
    },
  };
  // The last check-in stays until the next evening.
  const noted = [...book.all('note').keys()].filter((d) => isDay(d) && d <= today && d >= plusDays(today, -1)).sort().pop();
  const note = noted && book.get('note', noted);
  if (note && text(note.text)) {
    const ideas = (Array.isArray(note.ideas) ? note.ideas : []).map(rec).filter((i): i is Rec => !!i && !!text(i.id) && !!text(i.say)).slice(0, 3);
    out.checkIn = {
      day: noted, text: text(note.text), kind: text(note.kind) || 'usual',
      ideas: ideas.map((i) => {
        const state = book.all('idea').get(`${noted}|${text(i.id)}`);
        return { id: text(i.id), say: text(i.say), ...(state === 'taken' || state === 'skipped' ? { state } : {}), ...(rec(i.add) ? { add: rec(i.add) } : {}), ...(rec(i.change) ? { change: rec(i.change) } : {}) };
      }),
    };
  }
  // Without one from Claude, yesterday in plain numbers.
  const past = days[days.length - 2];
  if (!out.checkIn && past && past.day === plusDays(today, -1) && past.count && !past.resting) out.checkIn = { day: past.day, text: plainWords(past, now), kind: 'plain', ideas: [] };
  for (const [from, v] of book.all('rest')) if (isDay(from) && book.resting(today) && from <= today) {
    const to = rec(v)?.to;
    if (!isDay(to) || to >= today) out.rest = { from, ...(isDay(to) ? { to } : {}) };
  }
  return out;
}

function plainWords(d: DayView, now: DayView): string {
  const did = `${d.count} ${d.count === 1 ? 'thing' : 'things'} done, for ${d.points} ${d.points === 1 ? 'point' : 'points'}.`;
  const how = d.big ? 'A big day, so take it slowly today.' : d.gain >= 1 ? 'That was a good day.' : d.gain >= 0.5 ? 'That was over half a good day, and it counts.' : 'A small day, and it counts.';
  return `Yesterday: ${did} ${how} Today needs ${now.bar} points.`;
}

// MARK: Things the person does

export type Action =
  | { do: 'felt'; day: string; id: string; v: 1 | -1 }
  | { do: 'part'; day: string; id: string; share: number; said?: string }
  | { do: 'unpart'; day: string; id: string }
  | { do: 'cut' | 'more'; day: string }
  | { do: 'challenge'; day: string; done: boolean }
  | { do: 'goal'; id: string; goal: Rec }
  | { do: 'end'; id: string; how: 'done' | 'asleep'; day: string }
  | { do: 'wake'; id: string; day: string }
  | { do: 'forget'; id: string }
  | { do: 'link'; task: string; goal: string | null }
  | { do: 'tally'; goal: string; id: string; day: string }
  | { do: 'untally'; goal: string }
  | { do: 'far'; goal: string; done: number; by: 'you' | 'gemini'; why?: string; day: string }
  | { do: 'send'; probe: string; goal: string; find: Rec; day: string; at: number }
  | { do: 'rest'; from: string; to?: string }
  | { do: 'back'; day: string }
  | { do: 'idea'; day: string; id: string; v: 'taken' | 'skipped' }
  | { do: 'seen'; keys: string[] }
  | { do: 'moved'; id: string }
  | { do: 'price'; id: string; p: number; by: 'you' | 'gemini'; why?: string; big?: boolean }
  | { do: 'block'; day: string; id: string; v: string };

/** What something would be worth, before it's a task. */
export function priceOf(game: Record<string, unknown>, title: string, minutes: number, repeats = false): Price {
  const own = Object.fromEntries(Object.entries(game).filter(([k]) => k.startsWith('type/')));
  return new Book({ today: '', tasks: [], status: {}, lists: [], moods: {}, game: own }).price({ id: '', title, minutes, repeats });
}

/** The breaks in the records, as a quick question: is this day one of them? */
export function breaks(game: Record<string, unknown>): (day: string) => boolean {
  const all = Object.entries(game).filter(([k]) => k.startsWith('rest/')).map(([k, v]) => ({ from: k.slice(5), to: rec(v)?.to })).filter((r) => isDay(r.from));
  return (day) => all.some((r) => day >= r.from && (!isDay(r.to) || day <= r.to));
}

/** The records that one action writes. Settling comes after. */
export function act(input: GameInput, a: Action): Changes {
  const book = new Book(input);
  const thing = (id: string) => {
    const t = input.tasks.find((x) => x.id === id);
    if (t) return { id, title: t.title, minutes: t.minutes, repeats: t.repeatDays.length > 0 };
    for (const l of input.lists) for (const i of l.items) if (i.id === id) return { id, title: i.title, minutes: itemMinutes(i), repeats: false };
    return undefined;
  };
  switch (a.do) {
    case 'felt': {
      const e = book.earns.get(a.day)?.get(a.id);
      if (!e || e.f) return {};
      const out: Changes = { [`earn/${a.day}|${a.id}`]: { ...e.rec, f: a.v, ...(a.v === 1 ? { p: Math.min(10, e.p + 1) } : {}) } };
      const t = thing(a.id);
      if (!t) return out;
      // It learns: the same thing is worth one point more, or less, from now on.
      const now = book.price(t);
      const p = between(1, now.p + a.v, 10);
      if (now.kind && now.by === 'list') {
        const kind = book.index.byId.get(now.kind)!;
        out[`type/${now.kind}`] = { ...(book.get('type', now.kind) ?? {}), p: between(1, kind.points + a.v, 10), by: 'you' };
      } else if (t.repeats) out[`price/${a.id}`] = { p, by: 'you', why: now.why, t: sameAs(t.title), m: t.minutes };
      return out;
    }
    case 'part': {
      const t = thing(a.id);
      if (!t) return {};
      const old = book.earns.get(a.day)?.get(a.id);
      if (old && old.s === undefined) return {};
      const price = book.price(t);
      const s = between(0.1, Math.round(a.share * 100) / 100, 1);
      const goal = book.all('link').get(a.id);
      return { [`earn/${a.day}|${a.id}`]: { ...(old?.rec ?? {}), p: Math.max(old?.p ?? 0, 1, Math.round(price.p * s)), n: sameAs(t.title), m: t.minutes, s, ...(price.kind ? { k: price.kind } : {}), ...(typeof goal === 'string' ? { g: goal } : {}), ...(a.said ? { said: a.said.slice(0, 300) } : {}) } };
    }
    case 'unpart':
      return book.earns.get(a.day)?.get(a.id)?.s !== undefined ? { [`earn/${a.day}|${a.id}`]: null } : {};
    case 'cut':
    case 'more':
      return { [`${a.do}/${a.day}`]: true };
    case 'challenge': {
      const dare = rec(book.get('bar', a.day)?.challenge);
      return { [`earn/${a.day}|challenge`]: a.done ? { p: between(1, Math.round(num(dare?.p) ?? 3), 5), n: 'the challenge', m: 0 } : null };
    }
    case 'goal':
      return { [`goal/${a.id}`]: { ...(book.get('goal', a.id) ?? {}), ...a.goal } };
    case 'end':
      return { [`end/${a.id}`]: { how: a.how, day: a.day } };
    case 'wake': {
      const g = book.get('goal', a.id);
      return { [`end/${a.id}`]: null, ...(g ? { [`goal/${a.id}`]: { ...g, woke: a.day } } : {}) };
    }
    case 'forget': {
      // Only something that was just made by mistake: no work and no finds are lost.
      const out: Changes = { [`goal/${a.id}`]: null, [`end/${a.id}`]: null, [`far/${a.id}`]: null };
      for (const [id, g] of book.all('goal')) if (rec(g)?.of === a.id) out[`goal/${id}`] = null;
      for (const [task, goal] of book.all('link')) if (goal === a.id || out[`goal/${goal}`] === null) out[`link/${task}`] = null;
      return out;
    }
    case 'link':
      return { [`link/${a.task}`]: a.goal };
    case 'tally':
      return { [`tally/${a.goal}/${a.id}`]: a.day };
    case 'untally': {
      const last = [...book.all('tally')].filter(([k]) => k.startsWith(a.goal + '/')).sort((x, y) => (String(x[1]) < String(y[1]) ? -1 : 1)).pop();
      return last ? { [`tally/${last[0]}`]: null } : {};
    }
    case 'far': {
      const old = book.get('far', a.goal);
      return { [`far/${a.goal}`]: { done: between(0, Math.round(a.done), 100), by: a.by, day: a.day, ...(a.why ? { why: a.why.slice(0, 200) } : {}), ...(a.by === 'gemini' && old?.by === 'claude' ? { was: num(old.done) } : {}) } };
    }
    case 'send':
      return book.has('probe', a.probe) ? {} : { [`probe/${a.probe}`]: { ...a.find, g: a.goal, day: a.day, at: a.at, from: bestThing(book, a.day) } };
    case 'rest':
      return { [`rest/${a.from}`]: a.to ? { to: a.to } : {} };
    case 'back': {
      const out: Changes = {};
      for (const [from, v] of book.all('rest')) {
        const to = rec(v)?.to;
        if (isDay(to) && to < a.day) continue;
        out[`rest/${from}`] = from >= a.day ? null : { to: plusDays(a.day, -1) };
      }
      return out;
    }
    case 'idea':
      return { [`idea/${a.day}|${a.id}`]: a.v };
    case 'seen':
      return Object.fromEntries(a.keys.map((k) => [`seen/${k}`, true]));
    case 'moved':
      return { [`moved/${a.id}`]: (num(book.all('moved').get(a.id)) ?? 0) + 1 };
    case 'price': {
      const t = thing(a.id);
      const p = goodPoints(a.p);
      if (!t || !p) return {};
      const old = book.get('price', a.id);
      // A quick guess never replaces a real price.
      if (a.by === 'gemini' && !book.price(t).rough) return {};
      return { [`price/${a.id}`]: { p, by: a.by, t: sameAs(t.title), m: t.minutes, ...(a.why ? { why: a.why.slice(0, 120) } : old && a.by === 'you' && text(old.why) ? { why: text(old.why) } : {}), ...(a.big ? { big: true } : {}) } };
    }
    case 'block':
      return { [`block/${a.day}|${a.id}`]: a.v };
  }
}

/** What that week was about: the biggest thing done in the last seven days. */
function bestThing(book: Book, day: string): string {
  let best: Earn | undefined;
  for (let i = 0; i < 7; i++) for (const e of book.earns.get(plusDays(day, -i))?.values() ?? []) if (e.id !== 'challenge' && e.s === undefined && (!best || e.p > best.p)) best = e;
  if (!best) return '';
  const t = book.input.tasks.find((x) => x.id === best!.id);
  if (t) return t.title;
  for (const l of book.input.lists) for (const i of l.items) if (i.id === best.id) return i.title;
  return '';
}

/** Which goal a new task probably belongs to: the one a task like it belonged to before, or one that shares its words. */
/** Words that many goals share, so they say less about which one it is. */
const PLAIN = new Set(words('read write finish learn make study work start pass build plan prepare complete improve practice book more good better week month year days time with from into this that'));

export function suggestGoal(input: GameInput, title: string): string | undefined {
  const book = new Book(input);
  const on = new Map([...book.all('goal')].filter(([id, g]) => rec(g) && !book.has('end', id) && rec(g)!.kind !== 'comet').map(([id, g]) => [id, rec(g)!]));
  const key = sameAs(title);
  for (const t of input.tasks) {
    const goal = book.all('link').get(t.id);
    if (typeof goal === 'string' && on.has(goal) && sameAs(t.title) === key) return goal;
  }
  const mine = new Set(words(title));
  let best: string | undefined;
  let top = 0;
  for (const [id, g] of on) {
    const shared = words(text(g.title)).reduce((n, w) => (w.length > 3 && mine.has(w) ? n + (PLAIN.has(w) ? 0.6 : 1) : n), 0) + (g.kind === 'moon' ? 0.5 : 0);
    if (shared >= 1 && shared > top) {
      top = shared;
      best = id;
    }
  }
  return best;
}

/** A word nobody else has for a new planet, so no two are the same, and not a world that's already in the sky. */
export function freshWord(game: Record<string, unknown>, title: string, random: () => number = Math.random): string {
  const taken = new Set(Object.entries(game).filter(([k, v]) => k.startsWith('goal/') && rec(v)?.kind === 'planet').map(([, v]) => worldOf(text(rec(v)!.word) || text(rec(v)!.title)).world));
  let word = '';
  for (let i = 0; i < 12; i++) {
    word = `${title}#${Math.floor(random() * 0xffffff).toString(16).padStart(6, '0')}`;
    if (!taken.has(worldOf(word).world)) break;
  }
  return word;
}

export { levelFor, reachedAt, replay, Book };
