// Reminders before timed tasks (NotificationManager.reschedule in the iPhone app), and the evening check-in.
// Orbit keeps running in the tray, so it checks the clock itself and shows its own toast or a Windows notification.
import { notify, readFile, writeFile } from './bridge';
import { addDays, dayKey, duration, minuteOfDay, timeString, weekday } from './model/day';
import { occurs, taskOrder, type AppStore } from './model/store';
import { autoStart, showPopup } from './shell';

const FIRED_FILE = 'reminders-fired.json';
const CHECK_IN_MINUTE = 21 * 60;

const startsIn = (start: number) => Math.max(0, Math.round((start - Date.now()) / 60_000));

export class Reminders {
  private fired = new Set<string>();
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private store: AppStore) {}

  async start() {
    try {
      const raw = await readFile(FIRED_FILE);
      if (raw) this.fired = new Set(JSON.parse(raw) as string[]);
    } catch {
      this.fired = new Set();
    }
    this.check();
    this.timer = setInterval(() => this.check(), 20_000);
  }

  stop() {
    clearInterval(this.timer);
  }

  private remember(id: string) {
    this.fired.add(id);
    // Keep only the last couple of days.
    const keep = new Set([dayKey(new Date()), dayKey(addDays(new Date(), -1)), dayKey(addDays(new Date(), 1))]);
    this.fired = new Set([...this.fired].filter((f) => keep.has(f.split('@')[1] ?? '')));
    void writeFile(FIRED_FILE, JSON.stringify([...this.fired]));
  }

  check() {
    const d = this.store.data;
    if (!d.onboarded) return;
    const now = new Date();
    const nowMs = now.getTime();
    const lead = d.settings.leadMinutes;

    if (d.settings.notifications) {
      for (const offset of [0, 1]) {
        const day = addDays(now, offset);
        const key = dayKey(day);
        const wd = weekday(day);
        const todays = d.tasks.filter((t) => t.startMinute !== undefined && occurs(t, key, wd)).sort(taskOrder);
        for (const task of todays) {
          if (d.status[key]?.[task.id]) continue;
          const fire = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, (task.startMinute ?? 0) - lead).getTime();
          const id = `task.${task.id}@${key}`;
          // Fire when the time comes, but not for reminders more than 10 minutes late (Orbit was closed).
          if (nowMs < fire || nowMs > fire + 10 * 60_000 || this.fired.has(id)) continue;
          this.remember(id);
          const start = fire + lead * 60_000;
          const title = `${task.emoji} ${task.title}`;
          const body = startsIn(start) > 0 ? `Starts in ${startsIn(start)} mins` : "Starting now. You've got this.";
          if (d.settings.reminderStyle === 'toast') {
            showPopup({
              title, body,
              params: () => {
                // It may have waited behind another reminder: skip it if it's been dealt with, and say the time that's left now.
                const t = this.store.task(task.id);
                if (!t || this.store.statusOf(t, key)) return undefined;
                const left = startsIn(start);
                return {
                  kind: 'reminder', task: t.id, day: key, emoji: t.emoji, title: `${t.title} ${left > 0 ? `in ${left} minute${left === 1 ? '' : 's'}` : 'now'}`,
                  meta: `${timeString(t.startMinute ?? 0)} · ${duration(t.minutes)}${t.subtasks.length ? ` · ${t.subtasks.length} tiny step${t.subtasks.length === 1 ? '' : 's'}` : ''}`,
                };
              },
            });
          } else {
            void notify(title, body);
          }
        }
      }
    }

    // Tasks that start their own timer. One that's already under way when Orbit opens gets the time it has left.
    const key = dayKey(now);
    const minute = minuteOfDay(now);
    for (const task of d.tasks) {
      if (!task.autoStart || task.startMinute === undefined || !occurs(task, key, weekday(now)) || d.status[key]?.[task.id]) continue;
      const left = task.startMinute + task.minutes - minute;
      const id = `auto.${task.id}@${key}`;
      if (minute < task.startMinute || left < 1 || this.fired.has(id)) continue;
      // Something else has the timer: this one waits for it.
      if (autoStart(task, key, left)) this.remember(id);
    }

    if (d.settings.eveningCheckIn) {
      const id = `checkin@${key}`;
      if (minute >= CHECK_IN_MINUTE && minute < CHECK_IN_MINUTE + 90 && !d.moods[key] && !this.fired.has(id)) {
        this.remember(id);
        showPopup({ title: 'How was today?', body: 'Take a moment to check in with yourself.', params: () => (d.moods[key] ? undefined : { kind: 'mood', day: key }) });
      }
    }
  }
}
