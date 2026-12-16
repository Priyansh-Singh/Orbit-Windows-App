// One day, in time-of-day sections, like the iPhone's Plan tab.
import { useEffect, useState } from 'preact/hooks';
import { dayKey, isToday, minuteOfDay, timeString } from '../../model/day';
import { store } from '../../model/store';
import { TIME_LABEL, TIMES_OF_DAY, timeOfDayFromMinute, type PlanTask, type TimeOfDay } from '../../model/types';
import { focus } from '../../focus';
import { Check } from '../art';
import { IconMore, IconPlus, TodIcon } from '../icons';
import { ui, useSubscribe } from '../state';
import { badgeColor, matches, openMenu, taskColors, taskMeta, useTaskClicks } from './common';

function useNow(): Date {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function TaskRow({ task, dateKey, upNext }: { task: PlanTask; dateKey: string; upNext: boolean }) {
  const status = store.statusOf(task, dateKey);
  const clicks = useTaskClicks(task, dateKey);
  const just = store.justDone && store.justDone.id === task.id && store.justDone.key === dateKey && Date.now() - store.justDone.at < 1500;
  const focusing = focus.taskId === task.id && focus.taskKey === dateKey && (focus.phase === 'running' || focus.phase === 'paused');
  const stepsDone = task.subtasks.filter((s) => store.isSubtaskDone(s.id, task, dateKey)).length;
  return (
    <>
      <div class="trow">
        <span class="time">{task.startMinute !== undefined ? timeString(task.startMinute) : ''}</span>
        <button class={`task ${status ?? ''} ${upNext && !status ? 'now' : ''}`} style={taskColors(task.color)} {...clicks}
          aria-label={`${task.title}${status ? `, ${status}` : ''}`}>
          <span class="badge" style={{ background: badgeColor(task.color) }}>{task.emoji}</span>
          <span class="tt">
            <b>{task.title}</b>
            <small>
              {focusing ? 'Focusing now' : taskMeta(task)}
              {task.subtasks.length > 0 && stepsDone > 0 ? ` · ${stepsDone}/${task.subtasks.length} done` : ''}
            </small>
          </span>
          <span class="more" aria-hidden="true" onClick={(e) => openMenu(task, dateKey, e)} onDblClick={(e) => e.stopPropagation()}>
            <IconMore size={14} />
          </span>
          <Check state={status} ring={!!just} />
        </button>
      </div>
      {task.subtasks.length > 0 && status !== 'skipped' && (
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

function Section({ tod, tasks, date, upNext, nowMinute }: { tod: TimeOfDay; tasks: PlanTask[]; date: Date; upNext?: string; nowMinute?: number }) {
  const key = dayKey(date);
  // The "now" line sits in the section the current time belongs to, before the first task that hasn't started yet.
  let nowIndex = -1;
  if (nowMinute !== undefined && tod !== 'anytime' && timeOfDayFromMinute(nowMinute) === tod) {
    const next = tasks.findIndex((t) => t.startMinute === undefined || t.startMinute > nowMinute);
    nowIndex = next < 0 ? tasks.length : next;
  }
  return (
    <section class="section" aria-label={TIME_LABEL[tod]}>
      <div class="sechead">
        <span class={`todpill tod-${tod}`}><TodIcon tod={tod} />{TIME_LABEL[tod]}</span>
        <button class="iconbtn" aria-label={`Add to ${TIME_LABEL[tod].toLowerCase()}`} onClick={() => ui.set({ editor: { day: key, timeOfDay: tod } })}><IconPlus size={13} /></button>
      </div>
      {tasks.map((t, i) => (
        <div key={t.id}>
          {i === nowIndex && <NowLine minute={nowMinute!} />}
          <TaskRow task={t} dateKey={key} upNext={t.id === upNext} />
        </div>
      ))}
      {nowIndex === tasks.length && <NowLine minute={nowMinute!} />}
    </section>
  );
}

function NowLine({ minute }: { minute: number }) {
  return (
    <div class="nowline" aria-hidden="true">
      <span>{timeString(minute)}</span>
    </div>
  );
}

export function DayView({ date }: { date: Date }) {
  useSubscribe(store, focus);
  const now = useNow();
  const key = dayKey(date);
  const all = store.tasksOn(date);
  const visible = all.filter((t) => matches(t, ui.search) && (store.settings.showCompleted || store.statusOf(t, key) !== 'done'));
  const p = store.dayProgress(date);
  const today = isToday(date);
  const upNext = today ? store.upNextId(date) : undefined;
  const nowMinute = today ? minuteOfDay(now) : undefined;
  const fraction = p.total ? (p.done + p.skipped) / p.total : 0;

  return (
    <>
      {p.total > 0 && (
        <div class="progressrow">
          <span style={{ whiteSpace: 'nowrap' }}>{p.done} of {p.total} done{p.skipped ? ` · ${p.skipped} skipped` : ''}</span>
          <div class="bar" style={{ flex: 1 }}><div style={{ width: `${Math.round(fraction * 100)}%` }} /></div>
          <span style={{ whiteSpace: 'nowrap' }}>{Math.round(fraction * 100)}%</span>
        </div>
      )}
      <div class="scroll">
        {all.length === 0 ? (
          <div class="empty">
            <div class="serif">A clear day</div>
            <div class="row" style={{ justifyContent: 'center', marginTop: 14 }}>
              <button class="btn" onClick={() => ui.set({ brainDump: true })}>Brain dump</button>
              <button class="btn primary" onClick={() => ui.set({ editor: { day: key } })}>New task</button>
            </div>
          </div>
        ) : visible.length === 0 ? (
          <div class="empty"><div class="serif">Nothing matches</div></div>
        ) : (
          TIMES_OF_DAY.map((tod) => {
            const tasks = visible.filter((t) => t.timeOfDay === tod);
            if (!tasks.length && tod === 'anytime') return null;
            return <Section key={tod} tod={tod} tasks={tasks} date={date} upNext={upNext} nowMinute={nowMinute} />;
          })
        )}
      </div>
    </>
  );
}
