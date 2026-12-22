// A task opened from the plan (TaskDetailSheet in TaskSheets.swift): do it, skip it, focus on it,
// tick off its tiny steps and read its notes.
import { useEffect, useState } from 'preact/hooks';
import { duration, repeatSummary, timeString } from '../../model/day';
import { store } from '../../model/store';
import { newId, TIME_LABEL, type PlanTask } from '../../model/types';
import { focusOn } from '../../shell';
import { Check, EmojiBadge } from '../art';
import { IconCheck, IconEdit, IconFocus, IconPlus, IconSkip, IconTrash, IconX, TodIcon } from '../icons';
import { Dialog, Menu, under, type At } from '../menu';
import { ui, useSubscribe, type DetailRequest } from '../state';
import { finish } from './common';

/** Points the timer at the task and opens the Focus screen, ready to start, like the iPhone does. */
export function goFocus(task: PlanTask, key: string) {
  focusOn(task, key);
  ui.set({ screen: 'focus', detail: null, menu: null });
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

export function TaskDetail({ request }: { request: DetailRequest }) {
  useSubscribe(store);
  const { id, key } = request;
  const task = store.task(id);
  const [step, setStep] = useState('');
  const [deleting, setDeleting] = useState<At | null>(null);
  const close = () => ui.set({ detail: null });
  // It may be deleted on the iPhone while it's open here.
  useEffect(() => {
    if (!task) close();
  }, [!task]);
  if (!task) return null;

  const status = store.statusOf(task, key);
  const done = task.subtasks.filter((s) => store.isSubtaskDone(s.id, task, key)).length;
  const meta = [task.startMinute !== undefined ? timeString(task.startMinute) : '', duration(task.minutes), repeatSummary(task.repeatDays)].filter(Boolean).join(' · ');
  const addStep = () => {
    const title = step.trim();
    if (!title) return;
    store.updateTask({ ...task, subtasks: [...task.subtasks, { id: newId(), title }] });
    setStep('');
  };

  return (
    <Dialog label={task.title} width="min(500px, calc(100vw - 48px))" guard={!!step.trim()} onClose={close}>
      <div class="dbody" style={{ gap: 18, padding: '20px 22px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
          <EmojiBadge emoji={task.emoji} color={task.color} size={52} />
          <span style={{ flex: 1 }} />
          <button class="iconbtn" aria-label="Edit" title="Edit" onClick={() => ui.set({ detail: null, editor: { task, day: key } })}><IconEdit size={15} /></button>
          <button class="iconbtn" aria-label="Delete" title="Delete" onClick={(e) => setDeleting(under(e, 'right'))}><IconTrash size={15} /></button>
          <button class="iconbtn" aria-label="Close" onClick={close}><IconX size={15} /></button>
        </div>
        <div>
          <h2 class="serif" style={{ margin: 0, fontSize: 26, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{task.title}</h2>
          <div class="row" style={{ marginTop: 10 }}>
            <span class={`todpill tod-${task.timeOfDay}`}><TodIcon tod={task.timeOfDay} />{TIME_LABEL[task.timeOfDay]}</span>
            <span class="muted" style={{ fontSize: 13, fontWeight: 500 }}>{meta}</span>
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
          <button class="act white" onClick={() => (status === 'done' || close(), finish(task, key))}><IconCheck size={14} />{status === 'done' ? 'Undo' : 'Done'}</button>
          <button class="act" onClick={() => store.toggleSkip(task, key)}><IconSkip size={14} />{status === 'skipped' ? 'Unskip' : 'Skip'}</button>
          <button class="act violet" onClick={() => goFocus(task, key)}><IconFocus size={14} />Focus</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span class="label" style={{ margin: 0 }}>Tiny steps</span>
            {task.subtasks.length > 0 && <span class="muted" style={{ fontSize: 12.5, fontWeight: 600 }}>{done}/{task.subtasks.length}</span>}
          </div>
          {!task.subtasks.length && <div class="muted" style={{ fontSize: 13 }}>Feeling stuck? Break it into steps so small they feel easy.</div>}
          {task.subtasks.map((s) => {
            const on = store.isSubtaskDone(s.id, task, key);
            return (
              <button key={s.id} class={`stepcard ${on ? 'done' : ''}`} aria-pressed={on} onClick={() => store.toggleSubtask(s.id, task, key)}>
                <Check state={on ? 'done' : undefined} />
                <span>{s.title}</span>
              </button>
            );
          })}
          <div class="slot editing" style={{ borderStyle: 'dashed', borderColor: 'var(--dashed)', height: 42 }}>
            <IconPlus size={13} />
            <input value={step} placeholder="Add a tiny step" aria-label="Add a tiny step" onInput={(e) => setStep((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && addStep()} />
            {step.trim() && <button class="btn link" onClick={addStep}>Add</button>}
          </div>
        </div>
        {task.notes && (
          <div>
            <div class="label">Notes</div>
            <div style={{ fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', userSelect: 'text', overflowWrap: 'anywhere' }}>{task.notes}</div>
          </div>
        )}
      </div>
      {deleting && <DeleteMenu task={task} dayOnly={key} at={deleting} onClose={() => setDeleting(null)} onDeleted={close} />}
    </Dialog>
  );
}
