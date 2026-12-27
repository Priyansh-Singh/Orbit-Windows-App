// The task card (TaskDetailSheet in TaskSheets.swift): what it is, when it is, and what you can do with it.
import { useEffect, useState } from 'preact/hooks';
import { draftFromTask } from '../../model/draft';
import { addDays, dateFromKey, dayKey, duration, fullTitle, longDuration, repeatSentence, shortTitle, startOfWeek, timeString } from '../../model/day';
import { store } from '../../model/store';
import { newId, TIME_LABEL, type PlanTask, type Subtask } from '../../model/types';
import { focus } from '../../focus';
import { focusOn, startSteps } from '../../shell';
import { Check, pastel } from '../art';
import { BreakItDown } from '../GeminiSetup';
import { IconCheck, IconDown, IconInbox, IconNot, IconPlan, IconRepeat, IconStart, IconUndo, TodIcon } from '../icons';
import { Dialog, Menu, under, type At } from '../menu';
import { Calendar, SheetHead, StepInput } from '../sheet';
import { ui, useSubscribe, type DetailRequest } from '../state';
import { Tag } from '../tags';
import { finish } from './common';
import { Worth } from '../planet/Worth';

/** Points the timer at the task and opens the Focus screen, ready to start, like the iPhone does. */
export function goFocus(task: PlanTask, key: string) {
  focusOn(task, key);
  ui.set({ screen: 'focus', detail: null, menu: null });
}

/** The same, with the timer already going. */
function startTask(task: PlanTask, key: string) {
  goFocus(task, key);
  if (focus.phase !== 'running') focus.toggle();
}

export function DeleteMenu({ task, dayOnly, at, onClose, onDeleted }: { task: PlanTask; dayOnly: string; at: At; onClose: () => void; onDeleted?: () => void }) {
  const act = (f: () => void) => () => (onClose(), onDeleted?.(), f());
  return (
    <Menu at={at} onClose={onClose} head="Delete this task?">
      {task.repeatDays.length ? (
        <>
          <button role="menuitem" onClick={act(() => (store.deleteTask(task, dayOnly), ui.say('Removed from this day')))}>Remove from this day only</button>
          <button role="menuitem" class="danger" onClick={act(() => (store.deleteTask(task), ui.say('Deleted')))}>Delete from every day</button>
        </>
      ) : (
        <button role="menuitem" class="danger" onClick={act(() => (store.deleteTask(task), ui.say('Deleted')))}>Delete</button>
      )}
    </Menu>
  );
}

function Reschedule({ task, from, onClose, onMoved }: { task: PlanTask; from: string; onClose: () => void; onMoved: () => void }) {
  const [day, setDay] = useState(dayKey(addDays(dateFromKey(from), 1)));
  const today = new Date();
  const quick = [...new Set([today, addDays(today, 1), addDays(today, 2), addDays(startOfWeek(today), 7)].map(dayKey))].filter((k) => k !== from);
  const move = (to: string) => {
    store.moveTask(task, from, to);
    onMoved();
    const name = shortTitle(dateFromKey(to));
    ui.say(`Moved to ${/^(Today|Tomorrow|Yesterday)$/.test(name) ? name.toLowerCase() : name}`);
  };
  return (
    <Dialog label="Reschedule" width="min(400px, calc(100vw - 48px))" onClose={onClose}>
      <SheetHead title="Reschedule" canSave={day !== from} onClose={onClose} onSave={() => move(day)} />
      <div class="sbody">
        <div class="row">
          {quick.map((k) => <button key={k} class="chip" onClick={() => move(k)}>{shortTitle(dateFromKey(k))}</button>)}
        </div>
        <div class="scard pad"><Calendar value={day} onPick={setDay} /></div>
        {task.repeatDays.length > 0 && <div class="muted" style={{ textAlign: 'center' }}>Only this day's one moves. The routine stays.</div>}
      </div>
    </Dialog>
  );
}

export function TaskDetail({ request }: { request: DetailRequest }) {
  useSubscribe(store);
  const { id, key } = request;
  const task = store.task(id);
  const [step, setStep] = useState('');
  const [lists, setLists] = useState<At | null>(null);
  const [moving, setMoving] = useState(false);
  const close = () => ui.set({ detail: null });
  // It may be deleted on the iPhone while it's open here.
  useEffect(() => {
    if (!task) close();
  }, [!task]);
  if (!task) return null;
  if (moving) return <Reschedule key="move" task={task} from={key} onClose={() => setMoving(false)} onMoved={close} />;

  const status = store.statusOf(task, key);
  const done = task.subtasks.filter((s) => store.isSubtaskDone(s.id, task, key)).length;
  const when = [TIME_LABEL[task.timeOfDay], task.startMinute !== undefined ? timeString(task.startMinute) : '', longDuration(task.minutes)].filter(Boolean).join(' · ');
  const timed = task.subtasks.filter((s) => s.minutes && !store.isSubtaskDone(s.id, task, key));
  const runSteps = () => (startSteps(task, key), ui.set({ screen: 'focus', detail: null }));
  const addStep = () => {
    const title = step.trim();
    if (!title) return;
    store.updateTask({ ...task, subtasks: [...task.subtasks, { id: newId(), title }] });
    setStep('');
  };

  // The task as it is by then: it may have changed on the iPhone since.
  const changeSteps = (change: (steps: Subtask[]) => Subtask[]) => {
    const now = store.task(id);
    if (now) store.updateTask({ ...now, subtasks: change(now.subtasks) });
  };

  return (
    <Dialog key="card" label={task.title} width="min(440px, calc(100vw - 48px))" tint={pastel(task.color)} guard={!!step.trim()} onClose={close}>
      <div class="shead">
        <button class="round wide" onClick={() => ui.set({ detail: null, editor: draftFromTask(task, key) })}>Edit</button>
        <span style={{ flex: 1 }} />
        <button class="round" aria-label="Close" title="Close" onClick={close}><IconDown size={17} /></button>
      </div>
      <div class="sbody" style={{ gap: 11 }}>
        <div class="emblem" style={{ background: pastel(task.color) }}>
          <span>{task.emoji}</span>
          {status && <span class="mark"><Check state={status} /></span>}
        </div>
        <h2 class="serif cardtitle">{task.title}</h2>
        <div class="scard info">
          <b>{fullTitle(dateFromKey(key))}</b>
          <span><TodIcon tod={task.timeOfDay} size={14} />{when}</span>
          <hr />
          <span><IconRepeat size={14} />{repeatSentence(task.repeatDays)}</span>
          {task.autoStart && <span><IconStart size={14} />Starts its own timer</span>}
          {!!task.tags?.length && <span class="tagline">{task.tags.map((t) => <Tag key={t} name={t} />)}</span>}
        </div>
        {status !== 'skipped' && <Worth id={task.id} day={key} title={task.title} minutes={task.minutes} done={status === 'done'} />}
        <div class="acts2">
          <button class="act" aria-haspopup="menu" onClick={(e) => setLists(under(e))}><IconInbox size={16} />Move to list</button>
          <button class="act" onClick={() => startTask(task, key)}><IconStart size={16} />Start task</button>
          <button class="act" onClick={() => (store.toggleSkip(task, key), status === 'skipped' || close())}>{status === 'skipped' ? <IconUndo size={16} /> : <IconNot size={16} />}{status === 'skipped' ? "Don't skip" : 'Skip task'}</button>
          <button class="act" onClick={() => setMoving(true)}><IconPlan size={16} />Reschedule</button>
        </div>
        {task.subtasks.length > 0 && (
          <div class="scard pad stepbox">
            <div class="stephead"><span>Tiny steps</span><span class="muted">{done}/{task.subtasks.length}</span></div>
            {task.subtasks.map((s) => {
              const on = store.isSubtaskDone(s.id, task, key);
              return (
                <button key={s.id} class={`stepline ${on ? 'done' : ''}`} aria-pressed={on} onClick={() => store.toggleSubtask(s.id, task, key)}>
                  <Check state={on ? 'done' : undefined} />
                  <span>{s.title}</span>
                  {s.minutes && <small>{duration(s.minutes)}</small>}
                </button>
              );
            })}
            <StepInput value={step} placeholder="Add a tiny step" onInput={setStep} onAdd={addStep} />
            {timed.length > 0 && <button class="act runsteps" onClick={runSteps}><IconStart size={16} />Time the steps · {duration(timed.reduce((n, s) => n + s.minutes!, 0))}</button>}
          </div>
        )}
        {!task.subtasks.length && <StepInput value={step} placeholder="Feeling stuck? Add a tiny first step" onInput={setStep} onAdd={addStep} />}
        <BreakItDown title={task.title} minutes={task.minutes} steps={task.subtasks}
          onAdd={(steps) => changeSteps((now) => [...now, ...steps])} onUndo={(ids) => changeSteps((now) => now.filter((s) => !ids.has(s.id)))} />
        {task.notes && <div class="scard pad notes">{task.notes}</div>}
        {/* Always in reach, however long the card is. */}
        <div class="donebar"><button class="act white" onClick={() => (status === 'done' || close(), finish(task, key))}>{status === 'done' ? <IconUndo size={15} /> : <IconCheck size={15} />}{status === 'done' ? 'Not done yet' : 'Done'}</button></div>
      </div>
      {lists && (
        <Menu at={lists} onClose={() => setLists(null)}>
          {store.data.lists.map((l) => (
            <button key={l.id} role="menuitem" onClick={() => (close(), store.moveToList(task, key, l.id), ui.say(`Moved to ${l.name}`))}><span>{l.emoji}</span>{l.name}</button>
          ))}
        </Menu>
      )}
    </Dialog>
  );
}
