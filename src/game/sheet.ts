// The day sheet: everything the game master needs to know about today, in as few words as possible.
// The app does all the counting, so the AI can't make numbers up. It decides what they mean (docs/game.md).
import { sameAs } from './match';
import { Book, daysBetween, plusDays, QUIET_AFTER, replay, view, weekOf, type GameInput, type GoalView, type ItemLike, type Rec, type TaskLike } from './rules';

export interface SheetTask extends TaskLike {
  emoji?: string;
  startMinute?: number;
  timeOfDay?: string;
  subtasks?: { id: string; title: string }[];
}
export interface SheetInput extends GameInput {
  tasks: SheetTask[];
  lists: { name?: string; items: ItemLike[] }[];
  moods: Record<string, { mood: number; wentWell?: string; tomorrow?: string }>;
  subtaskDone?: Record<string, string[]>;
  focusMinutes?: Record<string, number>;
  /** What time it is, like "23:06". */
  clock?: string;
  /** No device has points yet: the newest Orbit isn't installed, or hasn't synced. */
  fresh?: boolean;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MOODS = ['overwhelmed', 'drained', 'okay', 'good', 'great'];
const weekdayOf = (key: string) => new Date(`${key}T12:00:00Z`).getUTCDay();
const dayName = (key: string) => `${DAY_NAMES[weekdayOf(key)]} ${key.slice(5)}`;
const time = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const shortId = (id: string) => id.replace(/-/g, '').slice(0, 6).toUpperCase();
const quote = (s: string, max = 160) => `"${s.replace(/\s+/g, ' ').trim().slice(0, max)}"`;
const some = (list: string[], max: number, more: string) => (list.length > max ? [...list.slice(0, max), `  … and ${list.length - max} more ${more}`] : list);

function on(t: SheetTask, key: string): boolean {
  if (t.excludedDates?.includes(key)) return false;
  if (!t.repeatDays.length) return t.date === key;
  return key >= (t.startDate ?? key) && (!t.endDate || key <= t.endDate) && t.repeatDays.includes(weekdayOf(key) + 1);
}

/** The bar the app would pick for a day, and how far from it the game master may go. */
export function barsFor(input: GameInput, day: string): { fair: number; low: number; high: number } {
  const bar = (p?: number) => {
    const book = new Book(input);
    book.put(`bar/${day}`, p === undefined ? null : { p });
    return replay(book, day).pop()?.bar ?? 6;
  };
  return { fair: bar(), low: bar(1), high: bar(99) };
}

export function nightSheet(input: SheetInput): string {
  const { today } = input;
  const book = new Book(input);
  const v = view(input);
  const tomorrow = plusDays(today, 1);
  const out: string[] = [];
  const say = (...lines: string[]) => out.push(...lines);
  const rec = (x: unknown): Rec | undefined => (x && typeof x === 'object' ? (x as Rec) : undefined);
  const num = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const goals = new Map<string, GoalView>([...v.planets, ...v.moons, ...v.comets].map((g) => [g.id, g]));
  const goalOf = (id: string) => goals.get(String(book.all('link').get(id) ?? ''));
  const moved = (id: string) => num(book.all('moved').get(id)) ?? 0;
  const forGoal = (id: string) => (goalOf(id) ? `, for ${quote(goalOf(id)!.title, 60)}` : '');
  const thing = (id: string) => input.tasks.find((t) => t.id === id) ?? input.lists.flatMap((l) => l.items).find((i) => i.id === id);

  say(`DAY SHEET, ${dayName(today)} ${today.slice(0, 4)}${input.clock ? `, ${input.clock}` : ''}. The game started ${daysBetween(v.start, today)} days ago.`);
  if (v.rest) say(`ON A BREAK since ${v.rest.from}${v.rest.to ? ` until ${v.rest.to}` : ''}. No check-in while it lasts: save nothing tonight.`);

  // ---- today
  const t = v.today;
  say('', 'TODAY');
  say(`  ${t.points} of ${t.bar} points: ${t.big ? 'a big day, counts as 1.5 good days' : t.gain >= 1 ? `a good day (${t.gain.toFixed(1)})` : `${Math.round(t.gain * 100)}% of a good day`}.${t.why ? ` You set the bar last night: ${quote(t.why)}` : ' The app picked the bar.'}${t.cut ? ' He tapped "Too much today".' : ''}${t.more ? ` He asked for more${t.challenge?.done ? ' and did the challenge.' : '.'}` : ''}`);
  const status = input.status[today] ?? {};
  const list = [...(book.earns.get(today)?.values() ?? [])].filter((e) => e.id !== 'challenge').sort((a, b) => (a.t ?? 9999) - (b.t ?? 9999));
  const steps = (task?: SheetTask) => {
    const all = task?.subtasks ?? [];
    if (!all.length) return '';
    const done = input.subtaskDone?.[`${today}|${task!.id}`] ?? [];
    return `, ${done.length} of ${all.length} steps${done.length && done.length < all.length ? ` (left: ${all.filter((s) => !done.includes(s.id)).map((s) => s.title).join(' / ')})` : ''}`;
  };
  const line = (e: (typeof list)[number]) => {
    const real = num(book.all('time').get(`${today}|${e.id}`));
    return `  +${e.p} ${thing(e.id)?.title ?? e.n}, ${e.m} min${real ? ` (${real} on the timer)` : ''}${e.t !== undefined ? `, at ${time(e.t)}` : ''}${forGoal(e.id)}${e.f === 1 ? ', felt harder than its points' : e.f === -1 ? ', felt easier than its points' : ''}${e.said ? `. He said: ${quote(e.said, 300)}` : ''}  [${shortId(e.id)}]`;
  };
  const whole = list.filter((e) => e.s === undefined);
  const parts = list.filter((e) => e.s !== undefined);
  say('  Done:', ...(whole.length ? some(whole.map((e) => '  ' + line(e)), 25, 'done') : ['    nothing']));
  if (parts.length) say('  Started, not finished:', ...parts.map((e) => `  ${line(e)}, about ${Math.round(e.s! * 100)}% of the work${steps(input.tasks.find((x) => x.id === e.id))}`));
  const open = input.tasks.filter((x) => on(x, today) && !status[x.id] && !parts.some((e) => e.id === x.id));
  if (open.length) say('  Not done:', ...some(open.map((x) => `    ${x.title}, ${x.minutes} min${x.repeatDays.length ? ', repeats' : ''}${moved(x.id) ? `, put off ${moved(x.id)} times` : ''}${typeof book.all('block').get(`${today}|${x.id}`) === 'string' ? `, in the way: ${book.all('block').get(`${today}|${x.id}`)}` : ''}${forGoal(x.id)}${steps(x)}  [${shortId(x.id)}]`), 20, 'not done'));
  const ways = [...book.all('block')].map(([k, v]) => ({ day: k.split('|')[0], id: k.split('|')[1], v })).filter((w) => typeof w.v === 'string' && w.day < today && daysBetween(w.day, today) <= 7);
  if (ways.length) say(`  In the way lately: ${ways.sort((a, b) => (a.day < b.day ? 1 : -1)).slice(0, 5).map((w) => `${thing(w.id)?.title ?? 'something'} (${dayName(w.day)}): ${w.v}`).join('; ')}`);
  const skipped = input.tasks.filter((x) => on(x, today) && status[x.id] === 'skipped').map((x) => x.title);
  if (skipped.length) say(`  Skipped on purpose: ${skipped.join(', ')}`);
  const mood = input.moods[today];
  if (mood) say(`  Mood: ${MOODS[mood.mood] ?? mood.mood}.${mood.wentWell ? ` Went okay: ${quote(mood.wentWell, 300)}` : ''}${mood.tomorrow ? ` For tomorrow: ${quote(mood.tomorrow, 300)}` : ''}`);
  if (input.focusMinutes?.[today]) say(`  Focus timer: ${input.focusMinutes[today]} min`);

  // ---- the last two weeks
  const days = v.days.slice(-14);
  say('', 'THE LAST TWO WEEKS (points of the bar)');
  say('  ' + days.map((d) => `${dayName(d.day)}: ${d.resting ? 'break' : `${d.points}/${d.bar}${d.big ? ' big' : d.gain >= 1 ? ' good' : ''}${d.mode === 'push' ? ' push' : ''}${input.moods[d.day] ? `, felt ${MOODS[input.moods[d.day].mood] ?? ''}` : ''}`}`).join(' | '));
  const past = v.days.filter((d) => !d.resting);
  const run = (test: (d: (typeof past)[number]) => boolean) => {
    let n = 0;
    for (let i = past.length - 1; i >= 0 && test(past[i]); i--) n++;
    return n;
  };
  const good = run((d) => d.gain >= 1);
  const rough = run((d) => d.gain < 0.5);
  const active = past.filter((d) => d.count);
  say(`  Good days: ${active.filter((d) => d.gain >= 1).length} of ${past.length} (aim for 7 of 10). In a row now: ${good ? `${good} good` : rough ? `${rough} rough` : 'none'}.`);
  const hours = new Array(24).fill(0) as number[];
  let timed = 0;
  let plan = 0;
  let real = 0;
  let known = 0;
  for (const [day, m] of book.earns) if (daysBetween(day, today) < 28) for (const e of m.values()) {
    if (e.t !== undefined && e.m >= 15) (hours[Math.floor(e.t / 60)]++, timed++);
    const took = num(book.all('time').get(`${day}|${e.id}`));
    if (took && took >= 5 && e.s === undefined && e.m >= 10) ((plan += e.m), (real += took), known++);
  }
  if (timed >= 12) {
    let best = 0;
    for (let h = 1; h <= 21; h++) if (hours[h] + hours[h + 1] + hours[h + 2] > hours[best] + hours[best + 1] + hours[best + 2]) best = h;
    say(`  He finishes most between ${best}:00 and ${best + 3}:00 (${hours[best] + hours[best + 1] + hours[best + 2]} of ${timed}).`);
  }
  if (known >= 4) say(`  With the timer on, tasks take ${(real / plan).toFixed(1)} times as long as planned (${known} tasks).`);

  // ---- flags
  const flags: string[] = [];
  const low: string[] = [];
  for (let i = 0; i < 6; i++) {
    const m = input.moods[plusDays(today, -i)];
    if (m && m.mood <= 1) low.push(plusDays(today, -i));
    else if (m) break;
  }
  if (input.fresh) flags.push('His devices don’t have points yet: the newest Orbit isn’t installed, or hasn’t synced. Don’t mention points, planets or the bar in the card.');
  if (low.length >= 3) flags.push(`His mood has been low for ${low.length} check-ins in a row. Use kind "care": no coaching, kind words, and suggest talking to someone he trusts or a professional.`);
  else if (low[0] === today) flags.push('His mood is low today. Keep tomorrow light.');
  if (rough >= 3) flags.push(`${rough} rough days in a row. Use kind "gentle": a low bar, and one small thing for tomorrow.`);
  if (good >= 3 && !low.length) flags.push(`${good} good days in a row. If tomorrow has room, push a little and add a challenge.`);
  if (t.big) flags.push('Today was a big day, so the app keeps tomorrow low whatever you set.');

  // ---- tomorrow
  const bar = barsFor(input, tomorrow);
  const next = input.tasks.filter((x) => on(x, tomorrow)).sort((a, b) => (a.startMinute ?? 9999) - (b.startMinute ?? 9999));
  const price = (x: SheetTask) => v.prices[x.id] ?? book.price({ id: x.id, title: x.title, minutes: x.minutes, repeats: x.repeatDays.length > 0 });
  say('', `TOMORROW, ${dayName(tomorrow)}`);
  say(`  A fair bar is ${bar.fair}. The app allows ${bar.low} to ${bar.high}. What's planned adds up to ${next.reduce((n, x) => n + price(x).p, 0)} points.`);
  say(...(next.length ? some(next.map((x) => `  ${x.startMinute !== undefined ? time(x.startMinute) : x.timeOfDay ?? 'anytime'} ${x.title}, ${x.minutes} min, ${price(x).big ? 'big day' : `${price(x).p}${price(x).rough ? ' (rough)' : ''}`}${x.repeatDays.length ? ', repeats' : ''}${moved(x.id) >= 2 ? `, put off ${moved(x.id)} times` : ''}${forGoal(x.id)}  [${shortId(x.id)}]`), 25, 'planned') : ['  Nothing planned yet.']));
  const left = input.tasks.filter((x) => !x.repeatDays.length && x.date && x.date < today && x.date >= plusDays(today, -5) && !input.status[x.date]?.[x.id]);
  if (left.length) say(`  Left from earlier: ${left.slice(0, 8).map((x) => `${x.title} (${x.date!.slice(5)}${moved(x.id) ? `, put off ${moved(x.id)} times` : ''}) [${shortId(x.id)}]`).join(', ')}`);

  // ---- prices
  const need: string[] = [];
  const seen = new Set<string>();
  const ask = (id: string, title: string, minutes: number, rough: number, by: string, where: string, more = '') => {
    if (seen.has(sameAs(title) + minutes)) return;
    seen.add(sameAs(title) + minutes);
    need.push(`  [${shortId(id)}] ${title}, ${minutes} min, ${where}: ${rough}${by === 'gemini' ? ' from Gemini' : ' as a guess'}${more}`);
  };
  for (const [day, m] of book.earns) if (daysBetween(day, today) < 7) for (const e of m.values()) if (e.r && thing(e.id)) ask(e.id, thing(e.id)!.title, e.m || 15, e.p, v.prices[e.id]?.by ?? '', `done ${day.slice(5)}`);
  for (const id of v.unpriced) {
    const x = input.tasks.find((k) => k.id === id);
    const i = x ? undefined : input.lists.flatMap((l) => l.items).find((k) => k.id === id);
    if (x) ask(id, x.title, x.minutes, v.prices[id].p, v.prices[id].by, x.repeatDays.length ? 'repeats' : `planned ${x.date?.slice(5)}`, x.subtasks?.length ? `. Steps: ${x.subtasks.map((k) => k.title).join(' / ')}` : '');
    else if (i) ask(id, i.title, i.minutes ?? 15, v.prices[id].p, v.prices[id].by, 'on a to-do list');
  }
  say('', need.length ? 'NEEDS YOUR PRICE (only a rough one so far)' : 'PRICES: everything has one.');
  say(...some(need, 40, 'to price'));
  const felt = new Map<string, number>();
  for (const [day, m] of book.earns) if (daysBetween(day, today) < 21) for (const e of m.values()) if (e.f) felt.set(e.k ?? e.n, (felt.get(e.k ?? e.n) ?? 0) + e.f);
  const odd = [...felt].filter(([, n]) => Math.abs(n) >= 2).map(([k, n]) => `${book.index.byId.get(k)?.name ?? k} (${n > 0 ? 'harder' : 'easier'} ${Math.abs(n)} times, now ${book.index.byId.get(k)?.points ?? '?'}${book.index.byId.has(k) ? `, kind "${k}"` : ''})`);
  if (odd.length) say(`  Felt different than priced: ${odd.join('; ')}`);

  // ---- goals
  say('', 'GOALS');
  const idle = (g: GoalView) => {
    const last = [g.last, g.made].filter(Boolean).sort().pop()!;
    return daysBetween(last, today);
  };
  const did = (id: string) => {
    const rows: string[] = [];
    for (let d = plusDays(today, -6); d <= today; d = plusDays(d, 1)) for (const e of book.earns.get(d)?.values() ?? []) if (e.g === id) rows.push(`${thing(e.id)?.title ?? e.n} ${num(book.all('time').get(`${d}|${e.id}`)) ?? e.m} min${e.s !== undefined ? ` (part, ${Math.round(e.s * 100)}%)` : ''}${e.said ? `, ${quote(e.said, 200)}` : ''}`);
    return rows;
  };
  const goalLine = (g: GoalView, pad: string) => {
    const said = g.judged;
    const amount = g.measure !== 'finish' ? `${g.count} of ${g.target}${g.unit ? ` ${g.unit}` : ''}` : `${g.progress}% done${said ? ` (${said.by === 'you' ? 'he said so' : said.by === 'gemini' ? 'Gemini’s first idea' : 'you'}, ${said.day.slice(5)}: ${quote(said.why || 'no reason', 200)})` : (v.moons.some((m) => m.of === g.id && m.share) ? ' (from its steps)' : ' (nobody has judged it yet)')}`;
    say(`${pad}[${shortId(g.id)}] ${g.emoji} ${g.title}: ${g.share && g.of ? `${g.share}% of it, ` : ''}${amount}${g.due ? `, wanted by ${g.due}` : ''}${g.left !== undefined ? `, about ${g.left} h left` : ''}${g.to ? `, done ${g.from} to ${g.to}` : ''}${g.late ? ', LATE at this pace' : ''}. ${g.hours} h on ${g.worked} days${g.last ? `, last ${g.last.slice(5)}` : ''}.`);
    const week = did(g.id);
    if (week.length) say(`${pad}   this week: ${week.slice(-8).join('; ')}`);
  };
  const live = v.planets.filter((p) => p.state === 'on');
  for (const p of live) {
    goalLine(p, '  ');
    say(`     its planet: stage ${p.stage} of 8, ${p.quiet ? 'QUIET, nothing done for a week' : idle(p) >= 4 ? `goes quiet in ${Math.max(1, QUIET_AFTER - idle(p))} days` : 'fine'}`);
    for (const m of v.moons.filter((x) => x.of === p.id && x.state === 'on')) goalLine(m, '    ');
    const ended = v.moons.filter((x) => x.of === p.id && x.state === 'done');
    if (ended.length) say(`     finished: ${ended.map((m) => `${m.title} (${m.share ?? 0}%)`).join(', ')}`);
  }
  for (const m of v.moons.filter((x) => x.state === 'on' && !live.some((p) => p.id === x.of))) goalLine(m, '  ');
  for (const c of v.comets.filter((x) => x.state === 'on')) say(`  [${shortId(c.id)}] ${c.emoji} ${c.title} (this week): ${c.count} of ${c.target}, until ${c.due}`);
  if (!live.length && !v.moons.some((m) => m.state === 'on')) say('  None yet.');
  const judge = [...v.planets, ...v.moons].filter((g) => g.state === 'on' && g.measure === 'finish' && g.last === today && g.judged?.day !== today && !(g.kind === 'planet' && v.moons.some((m) => m.of === g.id && m.share)));
  const sunday = weekOf(tomorrow) === tomorrow;
  if (judge.length) say(`  Worked on today, so judge how far they are: ${judge.map((g) => `[${shortId(g.id)}] ${g.title}`).join(', ')}`);
  if (sunday && live.length) say('  It’s Sunday: go over every goal, its steps and their shares.');

  // ---- what was said before
  const tonight = rec(book.all('note').get(today));
  if (tonight) flags.push(`You already checked in today: ${quote(String(tonight.text ?? ''), 400)} Save a new one only if he asked for it, or if he has done more since.`);
  const notes = [...book.all('note')].filter(([d]) => d < today).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 3);
  if (notes.length) {
    say('', 'YOUR LAST CHECK-INS (don’t repeat yourself)');
    for (const [d, n] of notes) {
      const ideas = (Array.isArray(rec(n)?.ideas) ? (rec(n)!.ideas as Rec[]) : []).map((i) => `${quote(String(i.say ?? ''), 90)} ${book.all('idea').get(`${d}|${i.id}`) ?? 'not answered'}`);
      say(`  ${dayName(d)}: ${quote(String(rec(n)?.text ?? ''), 400)}${ideas.length ? ` Ideas: ${ideas.join('; ')}` : ''}`);
    }
  }
  const answers = [...book.all('idea').values()];
  if (answers.length >= 5) say(`  Of ${answers.length} ideas he took ${answers.filter((a) => a === 'taken').length}.`);
  const you = book.all('guide').get('you');
  const gemini = book.all('guide').get('prices');
  if (typeof you === 'string' && you) say('', 'YOUR NOTES ABOUT HIM', you.slice(0, 2500));
  say('', typeof gemini === 'string' && gemini ? `THE GUIDE GEMINI PRICES WITH\n${gemini.slice(0, 1200)}` : 'GEMINI HAS NO PRICE GUIDE YET.');
  if (flags.length) out.splice(1, 0, 'KEEP IN MIND', ...flags.map((f) => `  ! ${f}`), '');
  return out.join('\n');
}
