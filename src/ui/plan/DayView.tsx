// One day, in time-of-day sections, laid out like the iPhone's Plan tab (DayView.swift):
// a pill per section that folds it away, plain task cards, and a dashed slot to add one.
import { useState } from 'preact/hooks';
import { useSettling, type Settling } from '../settle';
import { addDays, dayKey, duration, isToday, sameDay, startOfWeek, timeString, weekdayShort } from '../../model/day';
import { doneTitle, isOpen, routineLine, routineState, ROUTINE_TITLE, splitDone, toggleOpen, type DayPart, type DoneToday } from '../../model/routines';
import { draftForDay } from '../../model/draft';
import { store } from '../../model/store';
import { TIME_LABEL, type PlanTask, type TimeOfDay } from '../../model/types';
import { calendars } from '../../calendars';
import { focus } from '../../focus';
import type { DayEvent } from '../../model/calendar';
import { Check, EmojiBadge } from '../art';
import { IconBell, IconCheck, IconDown, IconFocus, IconLeft, IconMore, IconPlus, IconRight, IconSmile, IconSpark, IconX, TodIcon } from '../icons';
import { gemini } from '../../gemini';
import { ui, useSubscribe } from '../state';
import { finish, matches, openDetail, openMenu, Points } from './common';
import { AskClaude, CheckInCard, Ring } from '../planet/parts';
import { grab, nudge } from './drag';
import { EventCard, eventsFor, mix } from './Events';
import { LeftoversCard } from './Leftovers';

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
  if (task.tags?.length) parts.push(task.tags.map((t) => `#${t}`).join(' '));
  return parts.join(' · ');
}

let clickTimer: ReturnType<typeof setTimeout> | undefined;

function TaskCard({ task, dateKey, upNext = false, finished = false, motion = '' }: {
  task: PlanTask;
  dateKey: string;
  upNext?: boolean;
  /** It's in the Done section, where nothing is dragged or sorted. */
  finished?: boolean;
  /** 'going' while it leaves its place, 'arrived' when it has just come to Done. */
  motion?: string;
}) {
  const status = store.statusOf(task, dateKey);
  const just = !!store.justDone && store.justDone.id === task.id && store.justDone.key === dateKey && Date.now() - store.justDone.at < 1500;
  const focusing = focus.taskId === task.id && focus.taskKey === dateKey && (focus.phase === 'running' || focus.phase === 'paused');
  // Click the circle to finish, double-click it to skip (TaskCard in Components.swift). Click the card to open it.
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
      <div class={`task ${status ?? ''} ${upNext && !status ? 'now' : ''} ${motion}`} role="group" aria-label={`${task.title}${status ? `, ${status}` : ''}`} data-task={task.id} onPointerDown={(e) => finished || grab(e, task, dateKey)}
        onKeyDown={(e) => {
          if (finished || !e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
          e.preventDefault();
          nudge(task, dateKey, e.currentTarget, e.key === 'ArrowUp' ? -1 : 1);
        }}
        onClick={() => openDetail(task, dateKey)} onContextMenu={(e) => openMenu(task, dateKey, e)}>
        <EmojiBadge emoji={task.emoji} color={task.color} muted={!!status} />
        <button class="tt" aria-label={`Open ${task.title}`}>
          <b>{task.title}</b>
          {!status && <small>{meta(task, dateKey, focusing)}</small>}
        </button>
        <button class="more" aria-label={`More for ${task.title}`} onClick={(e) => openMenu(task, dateKey, e)}>
          <IconMore size={14} />
        </button>
        {status !== 'skipped' && <Points id={task.id} day={status ? dateKey : undefined} />}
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

/** The repeating tasks of one part of the day, folded into a single card until you open it. */
function Routine({ part, dateKey, upNext, settling }: { part: DayPart; dateKey: string; upNext?: string; settling: Settling }) {
  const { tod, routine } = part;
  const list = store.settings.openRoutines;
  const open = isOpen(list, tod);
  const s = routineState(routine, (t) => store.statusOf(t, dateKey), upNext);
  const left = routine.filter((t) => !store.statusOf(t, dateKey));
  const now = !!upNext && routine.some((t) => t.id === upNext);
  return (
    <div class={`routine ${open ? 'open' : ''}`}>
      <button class={`task rcard ${s.finished ? 'done' : ''} ${now ? 'now' : ''}`} aria-expanded={open} aria-label={`${ROUTINE_TITLE[tod]}, ${routineLine(s)}`}
        onClick={() => store.updateSettings({ openRoutines: toggleOpen(list, tod, !open) })}>
        <span class={`rring tod-${tod}`} style={{ '--done': `${((s.done + s.skipped) / s.total) * 100}%` }}><span>{s.finished ? <IconCheck size={13} /> : <TodIcon tod={tod} size={14} />}</span></span>
        <span class="tt">
          <b>{ROUTINE_TITLE[tod]}</b>
          <small>{routineLine(s)}</small>
        </span>
        {!open && left.length > 0 && (
          <span class="rstack" aria-hidden="true">{left.slice(0, 4).map((t) => <EmojiBadge key={t.id} emoji={t.emoji} color={t.color} size={24} />)}{left.length > 4 && <i>+{left.length - 4}</i>}</span>
        )}
        <span class="chev"><IconDown size={13} /></span>
      </button>
      {open && <div class="rlist">{part.routineHere.map((t) => <TaskCard key={t.id} task={t} dateKey={dateKey} upNext={t.id === upNext} motion={settling.motion(t.id)} />)}</div>}
    </div>
  );
}

function Section({ part, events, date, upNext, settling }: { part: DayPart; events: DayEvent[]; date: Date; upNext?: string; settling: Settling }) {
  const [open, setOpen] = useState(true);
  const key = dayKey(date);
  const { tod } = part;
  return (
    <section class="section" aria-label={TIME_LABEL[tod]} data-tod={tod} data-day={key}>
      <button class={`pill tod-${tod} ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <TodIcon tod={tod} size={12} />
        {TIME_LABEL[tod].toUpperCase()}{part.left ? ` (${part.left})` : ''}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {part.routineHere.length > 0 && <Routine part={part} dateKey={key} upNext={upNext} settling={settling} />}
          {mix(part.rest, events, (t) => <TaskCard key={t.id} task={t} dateKey={key} upNext={t.id === upNext} motion={settling.motion(t.id)} />, (e) => <EventCard key={e.event.id} event={e} dateKey={key} />)}
          <button class="slot" onClick={() => ui.set({ quick: draftForDay(key, tod) })}>
            <span>{TOD_PLACEHOLDER[tod]}</span>
            <span class="plus"><IconPlus size={11} /></span>
          </button>
        </>
      )}
    </section>
  );
}

/** The part of a routine that's finished, as one card. */
function DoneRoutine({ tod, tasks, total, dateKey, settling }: { tod: TimeOfDay; tasks: PlanTask[]; total: number; dateKey: string; settling: Settling }) {
  const [open, setOpen] = useState(false);
  const s = routineState(tasks, (t) => store.statusOf(t, dateKey));
  const line = tasks.length === total || s.skipped ? routineLine(s) : `${s.done} of ${total} done`;
  return (
    <div class={`routine ${open ? 'open' : ''}`}>
      <button class="task rcard done" aria-expanded={open} aria-label={`${ROUTINE_TITLE[tod]}, ${line}`} onClick={() => setOpen(!open)}>
        <span class={`rring tod-${tod}`} style={{ '--done': `${(tasks.length / total) * 100}%` }}><span><IconCheck size={13} /></span></span>
        <span class="tt">
          <b>{ROUTINE_TITLE[tod]}</b>
          <small>{line}</small>
        </span>
        <span class="chev"><IconDown size={13} /></span>
      </button>
      {open && <div class="rlist">{tasks.map((t) => <TaskCard key={t.id} task={t} dateKey={dateKey} finished motion={settling.motion(t.id)} />)}</div>}
    </div>
  );
}

/** What's finished on this day, out of the way of what isn't. */
function Done({ done, dateKey, settling }: { done: DoneToday; dateKey: string; settling: Settling }) {
  const [open, setOpen] = useState(true);
  if (!done.done && !done.skipped) return null;
  return (
    <section class="section donesec" aria-label="Done">
      <button class={`pill donepill ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <IconCheck size={12} />
        {doneTitle(done).toUpperCase()}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {done.routines.map((r) => <DoneRoutine key={r.tod} {...r} dateKey={dateKey} settling={settling} />)}
          {done.tasks.map((t) => <TaskCard key={t.id} task={t} dateKey={dateKey} finished motion={settling.motion(t.id)} />)}
        </>
      )}
    </section>
  );
}

/** The week along the top, like the iPhone's (WeekStrip in DayView.swift). */
function WeekStrip({ date }: { date: Date }) {
  const start = startOfWeek(date);
  const go = (d: Date) => ui.set({ cursor: d });
  return (
    <div class="strip" role="group" aria-label="Week">
      <button class="iconbtn" aria-label="Previous week" onClick={() => go(addDays(date, -7))}><IconLeft size={14} /></button>
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d) => {
        const on = sameDay(d, date);
        return (
          <button key={dayKey(d)} class={`sday ${on ? 'on' : ''} ${isToday(d) ? 'today' : ''}`} aria-pressed={on} data-dropday={dayKey(d)} aria-label={d.toDateString()} onClick={() => go(d)}>
            <span class="dn">{weekdayShort(d)}</span>
            <span class="num">{d.getDate()}</span>
            <span class="bar1" />
          </button>
        );
      })}
      <button class="iconbtn" aria-label="Next week" onClick={() => go(addDays(date, 7))}><IconRight size={14} /></button>
    </div>
  );
}

/** Small nudges towards things you may not have tried. Each stays until you close it. */
function Tips() {
  const all = [
    ...(store.settings.notifications ? [] : [{ id: 'reminders', title: 'Turn on reminders', color: '#F1F1FA', icon: <IconBell size={18} />, run: () => (store.updateSettings({ notifications: true }), ui.say('Reminders are on')) }]),
    { id: 'braindump', title: 'Brain dump your mind', color: '#E8E3FB', icon: <IconSpark size={18} />, run: () => ui.set({ brainDump: true }) },
    { id: 'focus', title: 'Try a focus timer', color: '#E5E98C', icon: <IconFocus size={18} />, run: () => ui.set({ screen: 'focus' }) },
    { id: 'mood', title: 'Check in with yourself', color: '#F6D9CB', icon: <IconSmile size={18} />, run: () => ui.set({ reflect: dayKey(new Date()) }) },
  ].filter((t) => !store.data.dismissedTips.includes(t.id));
  if (!all.length) return null;
  return (
    <div class="tips">
      {all.map((t) => (
        <div key={t.id} class="tip" style={{ background: t.color }}>
          <button class="tgo" onClick={t.run}>{t.icon}<span>{t.title}</span></button>
          <button class="tx" aria-label={`Hide "${t.title}"`} onClick={() => store.dismissTip(t.id)}><IconX size={11} /></button>
        </div>
      ))}
    </div>
  );
}

/** Gemini could guess points for new tasks right away. It asks once, because that sends their names to Google. */
function GuessPoints() {
  useSubscribe(gemini);
  if (!gemini.isOn || store.settings.geminiPoints || !store.game.unpriced.length) return null;
  const say = (geminiPoints: 'yes' | 'no') => store.updateSettings({ geminiPoints });
  return (
    <section class="gcard onplan" aria-label="Points for new tasks">
      <div class="ghead"><h2>Points for new tasks</h2></div>
      <p>Gemini can guess them right away, until Claude has looked. Google then gets the name and length of each new task, and Claude’s short guide to your prices.</p>
      <div class="gbtns left"><button class="btn rounded primary" onClick={() => say('yes')}>Let it guess</button><button class="btn rounded" onClick={() => say('no')}>No thanks</button></div>
    </section>
  );
}

/** How close today is to a good day. */
function DayPoints() {
  const { today } = store.game;
  return (
    <>
      <span style={{ flex: 1 }} />
      <AskClaude />
      <button class="daypts" title="Open the Planet tab" onClick={() => ui.set({ screen: 'planet' })}>
        <Ring size={20} width={3.5} fraction={today.big ? 1 : today.points / today.bar} />
        {today.big ? 'A big day' : today.gain >= 1 ? `${today.points} points, a good day ✨` : `${today.points} of ${today.bar} points`}
      </button>
    </>
  );
}

function progressText(done: number, skipped: number, total: number): string {
  if (total > 0 && done + skipped === total) return 'All wrapped up ✨';
  if (skipped > 0) return `${done} of ${total} done · ${skipped} skipped`;
  return `${done} of ${total} done`;
}

export function DayView({ date }: { date: Date }) {
  useSubscribe(store, focus, calendars);
  const key = dayKey(date);
  const events = eventsFor(date, ui.search);
  const all = store.tasksOn(date).filter((t) => matches(t, ui.search));
  const settling = useSettling(key, all.filter((t) => store.statusOf(t, key)).map((t) => t.id));
  // While searching, matching tasks are never hidden inside a routine.
  const { parts, done } = splitDone(all, (t) => store.statusOf(t, key), store.settings.groupRoutines && !ui.search.trim(), (t) => settling.held(t.id));
  const p = store.dayProgress(date);
  const upNext = isToday(date) ? store.upNextId(date) : undefined;
  const fraction = p.total ? (p.done + p.skipped) / p.total : 0;

  return (
    <div class="scroll">
      <WeekStrip date={date} />
      {isToday(date) && !ui.search.trim() && <GuessPoints />}
      {isToday(date) && !ui.search.trim() && <CheckInCard onPlan />}
      {isToday(date) && !ui.search.trim() && <LeftoversCard />}
      {isToday(date) && !ui.search.trim() && <Tips />}
      {p.total > 0 && (
        <div class="progressrow">
          <div class="capsule"><div style={{ width: `${Math.max(4, Math.round(fraction * 100))}%` }} /></div>
          <span>{progressText(p.done, p.skipped, p.total)}</span>
          {isToday(date) && <DayPoints />}
        </div>
      )}
      {ui.search.trim() && !all.length && !events.length ? (
        <div class="empty"><div class="serif">Nothing matches</div></div>
      ) : (
        <div class="sections">
          {parts.map((part) => <Section key={`${key}-${part.tod}`} part={part} events={events.filter((e) => e.timeOfDay === part.tod)} date={date} upNext={upNext} settling={settling} />)}
          {store.settings.showCompleted && <Done key={`${key}-done`} done={done} dateKey={key} settling={settling} />}
        </div>
      )}
    </div>
  );
}
