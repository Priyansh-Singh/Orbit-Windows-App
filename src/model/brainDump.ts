// Turns a messy brain dump ("call mom, gym at 6pm, finish report asap and pay rent tomorrow")
// into tasks. A line-by-line port of the iPhone app's BrainDumpParser.swift, so both read text the same way.
import { guessEmoji, guessMinutes } from './catalog';
import { PRIORITY_RANK, timeOfDayFromMinute, type Priority, type TimeOfDay } from './types';

export interface PlannedStep {
  title: string;
  minutes?: number;
}

export interface ParsedTask {
  key: string;
  title: string;
  emoji: string;
  timeOfDay: TimeOfDay;
  startMinute?: number;
  minutes: number;
  priority: Priority;
  dayOffset: number;
  include: boolean;
  /** Tiny steps, when Gemini suggested some, with how long each takes. */
  steps?: PlannedStep[];
  tags?: string[];
}

export type PlannerMode = 'organize' | 'prioritize' | 'planDay';

export const PLANNER_MODES: { id: PlannerMode; title: string; emoji: string; prompt: string }[] = [
  { id: 'organize', title: 'Organize my thoughts', emoji: '🧠', prompt: 'Dump everything on your mind…' },
  { id: 'prioritize', title: 'Prioritize my to-dos', emoji: '✅', prompt: "List your to-dos, add 'urgent' or 'no rush'…" },
  { id: 'planDay', title: 'Plan my day', emoji: '📅', prompt: 'What do you want to get done today?' },
];

let counter = 0;

export function parseBrainDump(text: string, mode: PlannerMode = 'organize', now = new Date()): ParsedTask[] {
  const seen = new Set<string>();
  const result: ParsedTask[] = [];
  for (const fragment of split(text)) {
    const task = parseFragment(fragment, now);
    if (!task) continue;
    const key = task.title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(task);
  }
  if (mode === 'organize') return result;
  if (mode === 'prioritize') return prioritized(result);
  return schedule(prioritized(result), now);
}

// MARK: Splitting

function replaceAll(s: string, pattern: string, template: string): string {
  return s.replace(new RegExp(pattern, 'gi'), template);
}

function trimChars(s: string, chars: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && chars.includes(s[start])) start++;
  while (end > start && chars.includes(s[end - 1])) end--;
  return s.slice(start, end);
}

export function split(text: string): string[] {
  let s = text.split('\r').join('\n');
  s = replaceAll(s, '\\b([ap])\\.m\\.?', '$1m');
  for (const bullet of ['•', '·', '▪', '‣', '◦', '→']) s = s.split(bullet).join('\n');
  for (const sep of ['. ', '! ', '? ', ';', ',']) s = s.split(sep).join('\n');
  s = replaceAll(s, '\\s+(and then|and also|after that|then|also|plus)\\s+', '\n');

  const parts: string[] = [];
  for (const line of s.split('\n')) {
    let l = line.trim();
    l = l.replace(/^([-*+]|\d{1,2}[.)])\s*/i, '');
    l = trimChars(l, ' .!?-–—');
    if (!l) continue;
    parts.push(...splitOnAnd(l));
  }
  return parts;
}

function splitOnAnd(line: string): string[] {
  const pieces = replaceAll(line, '\\s+and\\s+', '\u001F').split('\u001F');
  if (pieces.length < 2) return [line];
  const ok = pieces.every((p) => p.split(' ').filter(Boolean).length >= 2);
  return ok ? pieces.map((p) => p.trim()) : [line];
}

// MARK: Fragment parsing

/** Finds the first match, blanks it out of `box.s`, and returns its groups. */
function extract(pattern: string, box: { s: string }): string[] | undefined {
  const re = new RegExp(pattern, 'i');
  const m = re.exec(box.s);
  if (!m) return undefined;
  box.s = box.s.slice(0, m.index) + ' ' + box.s.slice(m.index + m[0].length);
  return Array.from(m, (g) => g ?? '');
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseFragment(raw: string, now: Date): ParsedTask | undefined {
  const box = { s: ' ' + raw + ' ' };
  let dayOffset = 0;
  let tod: TimeOfDay | undefined;
  let start: number | undefined;
  let minutes: number | undefined;
  let priority: Priority = 'none';

  // Day
  let g: string[] | undefined;
  if (extract('\\b(tomorrow|tmrw|tmr)\\b', box)) {
    dayOffset = 1;
  } else if ((g = extract('\\b(?:on\\s+|next\\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b', box))) {
    const target = WEEKDAYS.indexOf(g[1].toLowerCase()) + 1;
    const today = now.getDay() + 1;
    dayOffset = target > 0 ? (target - today + 7) % 7 : 0;
  }
  if (extract('\\btonight\\b', box)) tod = 'evening';
  extract('\\btoday\\b', box);

  // Durations
  if ((g = extract('\\b(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*(?:h|hr|hrs|hour|hours)\\b', box))) {
    minutes = Math.round((parseFloat(g[1]) || 1) * 60);
  } else if ((g = extract('\\b(?:for\\s+)?(\\d+)\\s*(?:m|min|mins|minute|minutes)\\b', box))) {
    minutes = parseInt(g[1], 10);
  } else if (extract('\\b(?:for\\s+)?(?:half\\s+an\\s+hour|half\\s+hour)\\b', box)) {
    minutes = 30;
  } else if (extract('\\b(?:for\\s+)?(?:an|one)\\s+hour\\b', box)) {
    minutes = 60;
  }

  // Explicit times
  if ((g = extract('\\b(?:at|by|around|@|from)?\\s*(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm)\\b', box))) {
    let h = parseInt(g[1], 10) || 0;
    const m = parseInt(g[2], 10) || 0;
    const pm = g[3].toLowerCase() === 'pm';
    if (h === 12) h = pm ? 12 : 0;
    else if (pm) h += 12;
    if (h < 24 && m < 60) start = h * 60 + m;
  } else if ((g = extract('\\b(?:at|by|around|@|from)?\\s*([01]?\\d|2[0-3])[:.]([0-5]\\d)\\b', box))) {
    start = (parseInt(g[1], 10) || 0) * 60 + (parseInt(g[2], 10) || 0);
  } else if ((g = extract('\\b(?:at|around|@)\\s+(\\d{1,2})\\b(?!\\s*(?:min|mins|minutes|m|h|hr|hrs|hours?)\\b)', box))) {
    let h = parseInt(g[1], 10) || 0;
    if (h >= 1 && h <= 6) h += 12;
    if (h < 24) start = h * 60;
  } else if (extract('\\b(?:at\\s+)?(noon|midday)\\b', box)) {
    start = 12 * 60;
  }

  // Time-of-day words
  if (extract('\\b(?:this\\s+|in\\s+the\\s+)?evening\\b|\\bafter\\s+work\\b|\\bbefore\\s+bed\\b|\\bat\\s+night\\b', box)) {
    tod = 'evening';
  } else if (extract('\\b(?:this\\s+|in\\s+the\\s+)?afternoon\\b|\\bafter\\s+lunch\\b', box)) {
    tod = 'afternoon';
  } else if (extract('\\b(?:this\\s+|in\\s+the\\s+)?morning\\b|\\bfirst\\s+thing\\b|\\bbefore\\s+work\\b', box)) {
    tod = 'morning';
  }

  // Priority
  let isHigh = !!extract('!{2,}', box);
  if (extract('\\b(urgent|urgently|asap|important|high\\s+priority|top\\s+priority|critical)\\b', box)) isHigh = true;
  if (isHigh) {
    priority = 'high';
  } else if (extract('\\b(low\\s+priority|whenever|someday|eventually|no\\s+rush|if\\s+i\\s+have\\s+time|optional)\\b', box)) {
    priority = 'low';
  } else if (extract('\\b(medium\\s+priority|soon)\\b', box)) {
    priority = 'medium';
  }

  const title = cleanTitle(box.s);
  if ([...title].length < 2) return undefined;

  if (tod === undefined) {
    if (start !== undefined) {
      tod = timeOfDayFromMinute(start);
    } else {
      const lower = title.toLowerCase();
      if (lower.includes('breakfast')) tod = 'morning';
      else if (lower.includes('lunch')) tod = 'afternoon';
      else if (lower.includes('dinner') || lower.includes('bed')) tod = 'evening';
    }
  }
  if (start !== undefined) tod = timeOfDayFromMinute(start);

  const isQuick = title.toLowerCase().includes('quick');
  const finalMinutes = Math.max(1, Math.min(600, minutes ?? (isQuick ? 10 : guessMinutes(title))));

  const task: ParsedTask = {
    key: `p${++counter}`,
    title,
    emoji: guessEmoji(title),
    timeOfDay: tod ?? 'anytime',
    minutes: finalMinutes,
    priority,
    dayOffset,
    include: true,
  };
  if (start !== undefined) task.startMinute = start;
  return task;
}

// MARK: Ordering & scheduling

export function prioritized(tasks: ParsedTask[]): ParsedTask[] {
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (PRIORITY_RANK[a.t.priority] === PRIORITY_RANK[b.t.priority] ? a.i - b.i : PRIORITY_RANK[a.t.priority] - PRIORITY_RANK[b.t.priority]))
    .map((x) => x.t);
}

const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

/** Gives untimed tasks for today a slot, starting at the next quarter hour. */
export function schedule(tasks: ParsedTask[], now: Date): ParsedTask[] {
  const nowMinute = now.getHours() * 60 + now.getMinutes();
  let cursor = roundUp(nowMinute + 5, 15);
  const dayEnd = 22 * 60 + 30;
  const busy = tasks
    .filter((t) => t.dayOffset === 0 && t.startMinute !== undefined)
    .map((t) => [t.startMinute!, t.startMinute! + t.minutes] as const);
  const out = tasks.map((t) => ({ ...t }));
  for (const task of out) {
    if (task.dayOffset !== 0 || task.startMinute !== undefined) continue;
    let placed = false;
    let guard = 0;
    while (!placed && guard < 50) {
      guard++;
      const end = cursor + task.minutes;
      if (end > dayEnd) break;
      const clash = busy.find(([s, e]) => s < end && cursor < e);
      if (clash) {
        cursor = roundUp(clash[1] + 5, 5);
        continue;
      }
      task.startMinute = cursor;
      task.timeOfDay = timeOfDayFromMinute(cursor);
      cursor = roundUp(end + 5, 5);
      placed = true;
    }
  }
  return out
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const ka = [a.t.dayOffset, a.t.startMinute ?? 10_000, a.i];
      const kb = [b.t.dayOffset, b.t.startMinute ?? 10_000, b.i];
      for (let k = 0; k < 3; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k];
      return 0;
    })
    .map((x) => x.t);
}

// MARK: Titles

const FILLER_PREFIXES = [
  'i need to ', 'i have to ', "i've got to ", 'i gotta ', 'i should ', 'i must ', 'i want to ', "i'd like to ",
  'i will ', "i'll ", 'need to ', 'have to ', 'got to ', 'gotta ', 'should ', 'must ', 'remember to ',
  "don't forget to ", 'dont forget to ', 'want to ', 'try to ', 'please ', 'also ', 'and ', 'then ', 'to ',
  'maybe ', 'probably ',
];

const DANGLING_SUFFIXES = [' at', ' by', ' on', ' for', ' in the', ' in', ' this', ' the', ' from', ' around', ' and', ' to', ' until', ' before', ' after'];

const TRIM = ' ,.;:-–—!?()';

export function cleanTitle(raw: string): string {
  let t = raw.replace(/\s+/g, ' ');
  t = trimChars(t, TRIM);
  let changed = true;
  while (changed) {
    changed = false;
    const lower = t.toLowerCase();
    for (const p of FILLER_PREFIXES) {
      if (lower.startsWith(p)) {
        t = t.slice(p.length);
        changed = true;
        break;
      }
    }
    const lower2 = t.toLowerCase();
    for (const s of DANGLING_SUFFIXES) {
      if (lower2.endsWith(s)) {
        t = t.slice(0, t.length - s.length);
        changed = true;
        break;
      }
    }
    t = trimChars(t, TRIM);
  }
  const chars = [...t];
  if (!chars.length) return '';
  return chars[0].toUpperCase() + chars.slice(1).join('');
}
