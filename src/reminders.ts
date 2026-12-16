// Reminders before timed tasks (NotificationManager.reschedule in the iPhone app), and the evening check-in.
// Orbit keeps running in the tray, so it checks the clock itself and shows its own toast or a Windows notification.
import { notify, openWindow, readFile, writeFile } from './bridge';
import { addDays, dayKey, duration, minuteOfDay, timeString, weekday } from './model/day';
import { occurs, taskOrder, type AppStore } from './model/store';

const FIRED_FILE = 'reminders-fired.json';
const CHECK_IN_MINUTE = 21 * 60;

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
          const when = lead > 0 ? `in ${lead} minutes` : 'now';
          const body = lead > 0 ? `Starts in ${lead} mins` : "Starting now. You've got this.";
          if (d.settings.reminderStyle === 'toast') {
            void openWindow('toast', {
              kind: 'reminder', task: task.id, day: key, emoji: task.emoji, title: `${task.title} ${when}`,
              meta: `${timeString(task.startMinute ?? 0)} · ${duration(task.minutes)}${task.subtasks.length ? ` · ${task.subtasks.length} tiny steps` : ''}`,
            });
          } else {
            void notify(`${task.emoji} ${task.title}`, body);
          }
        }
      }
    }

    if (d.settings.eveningCheckIn) {
      const key = dayKey(now);
      const id = `checkin@${key}`;
      const minute = minuteOfDay(now);
      if (minute >= CHECK_IN_MINUTE && minute < CHECK_IN_MINUTE + 90 && !d.moods[key] && !this.fired.has(id)) {
        this.remember(id);
        void openWindow('toast', { kind: 'mood', day: key });
      }
    }
  }
}
