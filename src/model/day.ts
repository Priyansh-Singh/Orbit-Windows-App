// Local calendar days, as Orbit's Day helpers (Models.swift). Day keys are YYYY-MM-DD in local time.

export function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = date.getMonth() + 1;
  const d = date.getDate();
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Noon on that day, so adding days never trips over daylight saving. */
export function dateFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDays(date: Date, n: number): Date {
  const out = new Date(date);
  out.setDate(out.getDate() + n);
  return out;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** 1 = Sunday … 7 = Saturday, like Calendar's weekday. */
export function weekday(date: Date): number {
  return date.getDay() + 1;
}

export function sameDay(a: Date, b: Date): boolean {
  return dayKey(a) === dayKey(b);
}

export function isToday(date: Date): boolean {
  return sameDay(date, new Date());
}

/** Weeks start on Monday on Windows in most places; follow the system where it says Sunday. */
export function firstWeekday(): number {
  try {
    const info = (new Intl.Locale(navigator.language) as unknown as { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } });
    const week = info.getWeekInfo ? info.getWeekInfo() : info.weekInfo;
    if (week?.firstDay) return (week.firstDay % 7) + 1; // ISO 1 = Monday -> 2
  } catch {
    // fall through
  }
  return 2;
}

export function startOfWeek(date: Date, first = firstWeekday()): Date {
  const wd = weekday(date);
  const diff = (wd - first + 7) % 7;
  return startOfDay(addDays(date, -diff));
}

export function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function atMinute(day: Date, minute: number): Date {
  const m = Math.max(0, Math.min(24 * 60 - 1, minute));
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(m / 60), m % 60, 0, 0);
}

const TIME_FORMAT = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const HOUR_FORMAT = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });

/** "7:50 AM", or "07:50" where the PC uses a 24-hour clock, like the iPhone app. */
export function timeString(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  return TIME_FORMAT.format(new Date(2000, 0, 1, Math.floor(m / 60), m % 60));
}

export function hourLabel(hour: number): string {
  return HOUR_FORMAT.format(new Date(2000, 0, 1, hour % 24, 0));
}

/** "20m", "1h", "1h 30m", as the iPhone app writes it. */
export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const weekdayShort = (date: Date) => WEEKDAY_SHORT[date.getDay()];
export const weekdayLong = (date: Date) => WEEKDAY_LONG[date.getDay()];
export const monthName = (date: Date) => MONTHS[date.getMonth()];
export const weekdayShortOf = (wd: number) => WEEKDAY_SHORT[(wd - 1 + 7) % 7];

export function repeatSummary(days: number[]): string {
  const set = new Set(days);
  if (set.size === 0) return 'Once';
  if (set.size === 7) return 'Every day';
  if (set.size === 5 && [2, 3, 4, 5, 6].every((d) => set.has(d))) return 'Weekdays';
  if (set.size === 2 && set.has(1) && set.has(7)) return 'Weekends';
  return [...set].sort((a, b) => a - b).filter((d) => d >= 1 && d <= 7).map(weekdayShortOf).join(', ');
}

/** The same, as it reads on the task card. */
export function repeatSentence(days: number[]): string {
  const summary = repeatSummary(days);
  const one = new Set(days).size === 1 && days[0] >= 1 && days[0] <= 7;
  return { Once: 'Just once', Weekdays: 'Every weekday', Weekends: 'Every weekend' }[summary] ?? (one ? `Every ${WEEKDAY_LONG[days[0] - 1]}` : summary);
}

/** "15 minutes", "1 hour 30 minutes" */
export function longDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts = h ? [h === 1 ? '1 hour' : `${h} hours`] : [];
  if (m || !h) parts.push(m === 1 ? '1 minute' : `${m} minutes`);
  return parts.join(' ');
}

/** "Today", "Tomorrow", "Yesterday" or nothing. */
export function nearby(date: Date, now = new Date()): string | undefined {
  return [-1, 0, 1].map((n) => (sameDay(addDays(now, n), date) ? ['Yesterday', 'Today', 'Tomorrow'][n + 1] : undefined)).find(Boolean);
}

/** "Today · Thursday, December 17" */
export const fullTitle = (date: Date) => [nearby(date), `${weekdayLong(date)}, ${monthName(date)} ${date.getDate()}`].filter(Boolean).join(' · ');

/** "Today" or "Thu, Dec 17" */
export const shortTitle = (date: Date) => nearby(date) ?? `${weekdayShort(date)}, ${monthName(date).slice(0, 3)} ${date.getDate()}`;

export function relativeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
