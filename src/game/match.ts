// Finds the kind of task a title is about, and what that's worth, from Claude's price list (priceList.ts).
// The same code runs in the Windows app, in the iPhone app (JavaScriptCore) and in the planner skill (node).
import { GROUPS } from './priceList';

/** "~" grows with the length, "=" stays the same, "!" can fill a whole day. */
export type Growth = '~' | '=' | '!';

export interface Kind {
  id: string;
  name: string;
  group: string;
  /** How long a normal sitting takes, and what that's worth. */
  minutes: number;
  points: number;
  growth: Growth;
  why: string;
  phrases: string[][];
}

const SPELL: Record<string, string> = {
  practice: 'practise', practicing: 'practise', organize: 'organise', organizing: 'organise', apologize: 'apologise', favor: 'favour',
  prof: 'professor', mum: 'mom', mam: 'mom', mama: 'mom', papa: 'dad', grandparents: 'grandparent', exams: 'exam', uni: 'university', photos: 'photo', pics: 'photo',
  assignments: 'assignment', emails: 'email', mails: 'email', mail: 'email', docs: 'document', ppts: 'ppt', msg: 'message', msgs: 'message', txt: 'text', tmrw: 'tomorrow',
  groceries: 'grocery', veggies: 'vegetable', vegetables: 'vegetable', fridge: 'fridge', washroom: 'bathroom', loo: 'bathroom', telephone: 'phone', bday: 'birthday',
  revising: 'revise', revision: 'revision', vitamins: 'vitamin', hw: 'homework', gf: 'girlfriend', bf: 'boyfriend',
};
const SMALL = new Set(['the', 'a', 'an', 'my', 'your', 'to', 'of', 'for', 'on', 'in', 'at', 'and', 'with', 'some', 'it', 'this', 'that', 'is', 'be', 'more', 'min', 'mins', 'minute', 'hour', 'hr', 'hrs', 'today', 'tomorrow', 'tonight', 'am', 'pm']);

/** Words that say little on their own: "Finish my essay" is about the essay. */
const WEAK = new Set(['finish', 'complete', 'start', 'open', 'write', 'read', 'make', 'work', 'fix', 'message', 'text', 'reply', 'call', 'email', 'check', 'buy', 'order', 'pay', 'plan', 'prepare', 'review', 'update', 'learn', 'help', 'practise', 'present', 'draft', 'game', 'college', 'class', 'test', 'app', 'reading', 'post', 'pack', 'chapter', 'family', 'exam', 'article', 'build', 'talk', 'meeting', 'break', 'project', 'party'].map((w) => stemmed(w)));

/** The bare word: "studying", "studies" and "study" all come out the same. */
export const stem = (raw: string): string => stemmed(raw);

function stemmed(raw: string): string {
  let w = SPELL[raw] ?? raw;
  if (w.length <= 3) return w;
  if (/ies$/.test(w) && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (/(sh|ch|ss|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (/[^su]s$/.test(w)) w = w.slice(0, -1);
  const bare = /ing$/.test(w) && w.length > 5 ? w.slice(0, -3) : /ed$/.test(w) && w.length > 4 ? w.slice(0, -2) : w;
  if (bare !== w && /[aeiouy]/.test(bare)) w = /([bdgmnprt])\1$/.test(bare) ? bare.slice(0, -1) : bare;
  if (/e$/.test(w) && w.length > 3) w = w.slice(0, -1);
  return w.replace(/y$/, 'i');
}

/** A title as bare words, in order. Emoji, punctuation and small words are left out. */
export function words(text: string): string[] {
  const all = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const kept = all.filter((w) => !SMALL.has(w) && !/^\d+$/.test(w));
  return (kept.length ? kept : all).map(stem);
}

/** The same thing written slightly differently gives the same text, so doing it twice in a day can be told. */
export const sameAs = (title: string): string => words(title).join(' ').slice(0, 60) || title.trim().toLowerCase().slice(0, 60);

function readList(): Kind[] {
  const out: Kind[] = [];
  for (const [group, text] of Object.entries(GROUPS)) {
    for (const row of text.trim().split('\n')) {
      const [id, name, minutes, points, growth, why, list] = row.split('|');
      out.push({ id, name, group, minutes: +minutes, points: +points, growth: growth as Growth, why, phrases: phrasesOf(list) });
    }
  }
  return out;
}

const phrasesOf = (list: string): string[][] => list.split(';').map((p) => words(p)).filter((p) => p.length);

export const KINDS: Kind[] = readList();

/** Something personal in the list: another price for a kind, or a kind of its own. Record "type/<id>". */
export interface OwnKind {
  name?: string;
  words?: string[];
  m?: number;
  p?: number;
  why?: string;
  by?: string;
}

interface Index {
  kinds: Kind[];
  byId: Map<string, Kind>;
  weight: Map<string, number>;
  /** first word of a phrase -> phrases that hold it */
  find: Map<string, { kind: Kind; phrase: string[]; own: boolean }[]>;
}

function build(kinds: Kind[], own: Set<string>): Index {
  const used = new Map<string, Set<string>>();
  for (const k of kinds) for (const p of k.phrases) for (const w of p) (used.get(w) ?? used.set(w, new Set()).get(w)!).add(k.id);
  const weight = new Map([...used].map(([w, ids]) => [w, (WEAK.has(w) ? 0.4 : 1) / Math.sqrt(ids.size)]));
  const find: Index['find'] = new Map();
  // Its own name always finds it, without counting towards how rare a word is.
  for (const kind of kinds) for (const phrase of [...kind.phrases, words(kind.name)]) {
    for (const w of phrase) if (!weight.has(w)) weight.set(w, 0.3);
    // Look a phrase up by its rarest word.
    const key = phrase.reduce((a, b) => (weight.get(b)! > weight.get(a)! ? b : a));
    (find.get(key) ?? find.set(key, []).get(key)!).push({ kind, phrase, own: own.has(kind.id) });
  }
  return { kinds, byId: new Map(kinds.map((k) => [k.id, k])), weight, find };
}

const plain = build(KINDS, new Set());
let lastOwn = '';
let lastIndex = plain;

/** The list with somebody's own prices and kinds in it. */
export function listFor(own: Record<string, OwnKind>): Index {
  const ids = Object.keys(own);
  if (!ids.length) return plain;
  const now = JSON.stringify(own);
  if (now === lastOwn) return lastIndex;
  const mine = new Set<string>();
  const kinds = KINDS.map((k) => {
    const o = own[k.id];
    if (!o) return k;
    return { ...k, points: goodPoints(o.p) ?? k.points, minutes: o.m && o.m > 0 ? o.m : k.minutes, why: o.why || k.why, phrases: o.words?.length ? [...k.phrases, ...o.words.map(words).filter((p) => p.length)] : k.phrases };
  });
  for (const id of ids) {
    const o = own[id];
    if (plain.byId.has(id) || !o.name || !o.words?.length || !goodPoints(o.p)) continue;
    mine.add(id);
    kinds.push({ id, name: o.name, group: 'Yours', minutes: o.m && o.m > 0 ? o.m : 30, points: goodPoints(o.p)!, growth: '~', why: o.why ?? '', phrases: o.words.map(words).filter((p) => p.length) });
  }
  lastOwn = now;
  return (lastIndex = build(kinds, mine));
}

export const goodPoints = (p: unknown): number | undefined => (typeof p === 'number' && Number.isFinite(p) && p >= 1 && p <= 10 ? Math.round(p) : undefined);

const found = new WeakMap<Index, Map<string, Kind | null>>();

export function match(title: string, index: Index = plain): Kind | undefined {
  const seen = found.get(index) ?? found.set(index, new Map()).get(index)!;
  const known = seen.get(title);
  if (known !== undefined) return known ?? undefined;
  const kind = look(title, index);
  if (seen.size > 5000) seen.clear();
  seen.set(title, kind ?? null);
  return kind;
}

function look(title: string, index: Index): Kind | undefined {
  const t = words(title);
  if (!t.length) return undefined;
  const has = new Map<string, number>();
  t.forEach((w, i) => has.has(w) || has.set(w, i));
  let best: Kind | undefined;
  let top = 0;
  for (const w of has.keys()) for (const { kind, phrase, own } of index.find.get(w) ?? []) {
    if (!phrase.every((p) => has.has(p))) continue;
    let score = (phrase.length - 1) * 0.35 + (own ? 0.5 : 0);
    for (const p of phrase) score += index.weight.get(p)!;
    const at = phrase.map((p) => has.get(p)!);
    if (at.length > 1 && at.every((x, i) => !i || x === at[i - 1] + 1)) score += 0.2;
    // Titles start with what to do: "Email the bank", not "the bank's email".
    const first = Math.min(...at);
    score += first === 0 ? (WEAK.has(t[0]) ? 0.1 : 0.3) : 0.12 / (1 + first);
    if (score > top + 1e-9) {
      top = score;
      best = kind;
    }
  }
  return best;
}

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n)));

/** What a kind is worth at a given length. */
export function pointsAt(kind: Kind, minutes: number): number {
  if (kind.growth === '=') return kind.points;
  // The whole-day kinds are listed at a day's length, but a short one is still an intense two hours.
  const normal = kind.growth === '!' ? 120 : kind.minutes;
  return clamp(kind.points * Math.pow(Math.max(1, minutes) / normal, 0.6));
}

/** A rough price for something that isn't on the list. */
export const roughPoints = (minutes: number): number => clamp(4 * Math.pow(Math.max(1, minutes) / 30, 0.4));
