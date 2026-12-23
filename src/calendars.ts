// The calendars shown in the plan. Their addresses and the last copy of each stay on this PC; nothing of them is synced.
import { fetchCalendar, readFile, writeFile } from './bridge';
import { calendarUrl, eventsOn, ParsedCalendar, type CalendarEvent, type DayEvent } from './model/calendar';
import { addDays } from './model/day';
import { newId } from './model/types';

const FILE = 'calendars.json';
const EVERY = 15 * 60_000;

export interface CalendarSource {
  id: string;
  name: string;
  url: string;
  /** As a task's colour (types.ts). */
  color: number;
  on: boolean;
  /** The last copy, so the plan is complete without internet. */
  text?: string;
  fetchedAt?: number;
}

interface Saved {
  sources: CalendarSource[];
  /** Events that were hidden or turned into a task, by id. */
  hidden: string[];
}

class Calendars {
  sources: CalendarSource[] = [];
  hidden = new Set<string>();
  /** What went wrong the last time, by calendar. */
  problems = new Map<string, string>();
  busy = false;
  private parsed = new Map<string, ParsedCalendar>();
  private cache = new Map<string, CalendarEvent[]>();
  private listeners = new Set<() => void>();

  subscribe(l: () => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private changed() {
    this.cache.clear();
    for (const l of this.listeners) l();
  }

  async load() {
    try {
      const saved = JSON.parse((await readFile(FILE)) ?? 'null') as Saved | null;
      this.sources = (saved?.sources ?? []).filter((s) => s && typeof s.id === 'string' && typeof s.url === 'string');
      this.hidden = new Set(saved?.hidden ?? []);
    } catch (e) {
      console.error('the calendars', e);
    }
    for (const s of this.sources) this.parse(s);
    this.changed();
    setInterval(() => void this.refresh(), EVERY);
    void this.refresh();
  }

  private parse(s: CalendarSource) {
    if (!s.text) return;
    try {
      this.parsed.set(s.id, new ParsedCalendar(s.id, s.text));
    } catch {
      this.parsed.delete(s.id);
    }
  }

  private async save() {
    const saved: Saved = { sources: this.sources, hidden: [...this.hidden].slice(-500) };
    await writeFile(FILE, JSON.stringify(saved)).catch((e) => console.error('the calendars', e));
  }

  /** Reads the calendar at an address, and keeps it if that works. */
  async add(address: string, name = '') {
    const url = calendarUrl(address);
    if (!url) throw new Error("That isn't a calendar address. It starts with https:// or webcal://.");
    if (this.sources.some((s) => s.url === url)) throw new Error('That calendar is already here.');
    const text = await fetchCalendar(url).catch(() => {
      throw new Error("Orbit couldn't open that address. Check it, and your internet connection.");
    });
    const id = newId();
    let parsed: ParsedCalendar;
    try {
      parsed = new ParsedCalendar(id, text);
    } catch {
      throw new Error("There's no calendar at that address. Copy the one that ends in .ics or says iCal.");
    }
    const used = this.sources.map((s) => s.color);
    const color = [7, 6, 8, 4, 3, 9, 0].find((c) => !used.includes(c)) ?? this.sources.length % 10;
    this.sources = [...this.sources, { id, url, name: name.trim() || parsed.name || new URL(url).hostname, color, on: true, text, fetchedAt: Date.now() }];
    this.parsed.set(id, parsed);
    await this.save();
    this.changed();
  }

  update(id: string, change: Partial<Pick<CalendarSource, 'on' | 'name' | 'color'>>) {
    this.sources = this.sources.map((s) => (s.id === id ? { ...s, ...change } : s));
    void this.save();
    this.changed();
  }

  remove(id: string) {
    this.sources = this.sources.filter((s) => s.id !== id);
    this.parsed.delete(id);
    this.problems.delete(id);
    void this.save();
    this.changed();
  }

  async forgetAll() {
    this.sources = [];
    this.parsed.clear();
    this.problems.clear();
    this.hidden.clear();
    await this.save();
    this.changed();
  }

  hide(event: CalendarEvent) {
    this.hidden.add(event.id);
    void this.save();
    this.changed();
  }

  async refresh() {
    if (this.busy || !this.sources.length) return;
    this.busy = true;
    for (const s of [...this.sources]) {
      if (!s.on) continue;
      try {
        const text = await fetchCalendar(s.url);
        const parsed = new ParsedCalendar(s.id, text);
        if (!this.sources.some((x) => x.id === s.id)) continue;
        this.parsed.set(s.id, parsed);
        this.problems.delete(s.id);
        this.sources = this.sources.map((x) => (x.id === s.id ? { ...x, text, fetchedAt: Date.now() } : x));
      } catch {
        this.problems.set(s.id, "Couldn't update. Showing the last copy.");
      }
    }
    this.busy = false;
    await this.save();
    this.changed();
  }

  source(id: string) {
    return this.sources.find((s) => s.id === id);
  }

  on(day: Date): DayEvent[] {
    if (!this.sources.some((s) => s.on)) return [];
    // Worked out a month at a time, with a day to spare on each side.
    const month = `${day.getFullYear()}-${day.getMonth()}`;
    let events = this.cache.get(month);
    if (!events) {
      const from = addDays(new Date(day.getFullYear(), day.getMonth(), 1), -1);
      const to = addDays(new Date(day.getFullYear(), day.getMonth() + 1, 1), 1);
      events = this.sources.filter((s) => s.on).flatMap((s) => this.parsed.get(s.id)?.between(from, to) ?? []);
      this.cache.set(month, events);
    }
    return eventsOn(events, day).filter((e) => !this.hidden.has(e.event.id));
  }
}

export const calendars = new Calendars();
