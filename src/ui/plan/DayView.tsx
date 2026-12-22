// One day, in time-of-day sections, laid out like the iPhone's Plan tab (DayView.swift):
// a pill per section that folds it away, plain task cards, and a dashed slot to add one.
import { useState } from 'preact/hooks';
import { dayKey, duration, isToday, timeString } from '../../model/day';
import { store } from '../../model/store';
import { TIME_LABEL, TIMES_OF_DAY, type PlanTask, type TimeOfDay } from '../../model/types';
import { focus } from '../../focus';
import { Check, EmojiBadge } from '../art';
import { IconDown, IconMore, IconPlus, TodIcon } from '../icons';
import { ui, useSubscribe } from '../state';
import { finish, matches, openMenu } from './common';

export const TOD_PLACEHOLDER: Record<TimeOfDay, string> = {
  anytime: 'Anytime today works',
  morning: "What's on your morning list?",
  afternoon: "What's happening today?",
  evening: 'End the day your way',
};

/** "7:50 AM · 20m · 1/3 steps", as the iPhone writes it. */
function meta(task: PlanTask, key: string, focusing: boolean): string {
  if (focusing) return 'Focusing now';
  const parts: string[] = [];
  if (task.startMinute !== undefined) parts.push(timeString(task.startMinute));
  parts.push(duration(task.minutes));
  if (task.subtasks.length) {
    const done = task.subtasks.filter((s) => store.isSubtaskDone(s.id, task, key)).length;
    parts.push(`${done}/${task.subtasks.length} steps`);
  }
  return parts.join(' · ');
}

let clickTimer: ReturnType<typeof setTimeout> | undefined;

function TaskCard({ task, dateKey, upNext }: { task: PlanTask; dateKey: string; upNext: boolean }) {
  const status = store.statusOf(task, dateKey);
  const just = !!store.justDone && store.justDone.id === task.id && store.justDone.key === dateKey && Date.now() - store.justDone.at < 1500;
  const focusing = focus.taskId === task.id && focus.taskKey === dateKey && (focus.phase === 'running' || focus.phase === 'paused');
  // Click the circle to finish, double-click it to skip (TaskCard in Components.swift). Click the card for its menu.
  const onCheck = (e: MouseEvent) => {
    e.stopPropagation();
    if (e.detail > 1) return;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => finish(task, dateKey), 230);
  };
  const onSkip = (e: MouseEvent) => {
    e.stopPropagation();
    clearTimeout(clickTimer);
    store.toggleSkip(task, dateKey);
  };
  return (
    <>
      <div class={`task ${status ?? ''} ${upNext && !status ? 'now' : ''}`} role="group" aria-label={`${task.title}${status ? `, ${status}` : ''}`}
        onClick={(e) => openMenu(task, dateKey, e)} onContextMenu={(e) => openMenu(task, dateKey, e)}>
        <EmojiBadge emoji={task.emoji} color={task.color} muted={!!status} />
        <span class="tt">
          <b>{task.title}</b>
          {!status && <small>{meta(task, dateKey, focusing)}</small>}
        </span>
        <button class="more" aria-label={`More for ${task.title}`} onClick={(e) => openMenu(task, dateKey, e)}>
          <IconMore size={14} />
        </button>
        <button class="checkbtn" aria-label={status === 'done' ? `Mark ${task.title} not done` : `Finish ${task.title}`} onClick={onCheck} onDblClick={onSkip}>
          <Check state={status} ring={just} />
        </button>
      </div>
      {task.subtasks.length > 0 && !status && upNext && (
        <div class="steps">
          {task.subtasks.map((s) => {
            const done = store.isSubtaskDone(s.id, task, dateKey);
            return (
              <button key={s.id} class={`step ${done ? 'done' : ''}`} onClick={() => store.toggleSubtask(s.id, task, dateKey)}>
                <Check small state={done ? 'done' : undefined} />
                <span>{s.title}</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function Section({ tod, all, visible, date, upNext }: { tod: TimeOfDay; all: PlanTask[]; visible: PlanTask[]; date: Date; upNext?: string }) {
  const [open, setOpen] = useState(true);
  const key = dayKey(date);
  return (
    <section class="section" aria-label={TIME_LABEL[tod]}>
      <button class={`pill tod-${tod} ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <TodIcon tod={tod} size={12} />
        {TIME_LABEL[tod].toUpperCase()}{all.length ? ` (${all.length})` : ''}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {visible.map((t) => <TaskCard key={t.id} task={t} dateKey={key} upNext={t.id === upNext} />)}
          <button class="slot" onClick={() => ui.set({ editor: { day: key, timeOfDay: tod } })}>
            <span>{TOD_PLACEHOLDER[tod]}</span>
            <span class="plus"><IconPlus size={11} /></span>
          </button>
        </>
      )}
    </section>
  );
}

function progressText(done: number, skipped: number, total: number): string {
  if (total > 0 && done + skipped === total) return 'All wrapped up ✨';
  if (skipped > 0) return `${done} of ${total} done · ${skipped} skipped`;
  return `${done} of ${total} done`;
}

export function DayView({ date }: { date: Date }) {
  useSubscribe(store, focus);
  const key = dayKey(date);
  const all = store.tasksOn(date).filter((t) => matches(t, ui.search));
  const p = store.dayProgress(date);
  const upNext = isToday(date) ? store.upNextId(date) : undefined;
  const fraction = p.total ? (p.done + p.skipped) / p.total : 0;

  return (
    <div class="scroll">
      {p.total > 0 && (
        <div class="progressrow">
          <div class="capsule"><div style={{ width: `${Math.max(4, Math.round(fraction * 100))}%` }} /></div>
          <span>{progressText(p.done, p.skipped, p.total)}</span>
        </div>
      )}
      {ui.search.trim() && !all.length ? (
        <div class="empty"><div class="serif">Nothing matches</div></div>
      ) : (
        <div class="sections">
          {TIMES_OF_DAY.map((tod) => {
            const inSection = all.filter((t) => t.timeOfDay === tod);
            const visible = store.settings.showCompleted ? inSection : inSection.filter((t) => !store.statusOf(t, key));
            return <Section key={`${key}-${tod}`} tod={tod} all={inSection} visible={visible} date={date} upNext={upNext} />;
          })}
        </div>
      )}
    </div>
  );
}
