// Add task and Edit task (TaskEditor in TaskSheets.swift): one page for a task on a day or an item on a list.
// Each row shows its value; clicking it opens the choices underneath.
import { useState } from 'preact/hooks';
import { dateFromKey, duration, shortTitle, timeString, weekday, weekdayShortOf } from '../../model/day';
import { draftDay, draftMinutes, isNewDraft, saveDraft, wasRepeating, withTitle, type EntryDraft } from '../../model/draft';
import { isRoutine, ROUTINE_TITLE } from '../../model/routines';
import { store } from '../../model/store';
import { CUSTOM_COLOR, customColor, DEFAULT_START, newId, TIME_LABEL, TIMES_OF_DAY, timeOfDayFromMinute, type Priority, type TimeOfDay } from '../../model/types';
import { EmojiBadge, hexOf, itemColor, PASTEL_NAMES, pastel } from '../art';
import { EmojiPicker } from '../EmojiPicker';
import { BreakItDown } from '../GeminiSetup';
import { IconCheck, IconClock, IconEdit, IconFlag, IconPlan, IconRepeat, TodIcon } from '../icons';
import { Menu, under, type At } from '../menu';
import { Calendar, DURATIONS, SheetHead, SheetRow, StepsField } from '../sheet';
import { ui, useAutoFocus, useEscape } from '../state';
import { TagsField } from '../tags';
import { DeleteMenu } from './TaskDetail';
import { goalName, GoalMenu } from '../planet/Worth';

const WEEK = [2, 3, 4, 5, 6, 7, 1];
export const PRIORITIES: Priority[] = ['high', 'medium', 'low', 'none'];
export const priorityName = (p: Priority) => (p === 'none' ? 'No priority' : p[0].toUpperCase() + p.slice(1));

type Repeat = 'once' | 'daily' | 'weekdays' | 'weekends' | 'custom';
const REPEAT_LABEL: Record<Repeat, string> = { once: 'Just once', daily: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends', custom: 'Some days' };

export function repeatKind(days: number[]): Repeat {
  const is = (...want: number[]) => days.length === want.length && want.every((d) => days.includes(d));
  if (!days.length) return 'once';
  if (is(1, 2, 3, 4, 5, 6, 7)) return 'daily';
  if (is(2, 3, 4, 5, 6)) return 'weekdays';
  if (is(1, 7)) return 'weekends';
  return 'custom';
}

export function repeatDaysFor(kind: Repeat, custom: number[]): number[] {
  switch (kind) {
    case 'once': return [];
    case 'daily': return [1, 2, 3, 4, 5, 6, 7];
    case 'weekdays': return [2, 3, 4, 5, 6];
    case 'weekends': return [1, 7];
    case 'custom': return [...custom].sort((a, b) => a - b);
  }
}

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromTime = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : undefined;
};

type Open = 'look' | 'day' | 'time' | 'duration' | 'repeat' | null;

export function TaskEditor({ start }: { start: EntryDraft }) {
  const [draft, setDraft] = useState(start);
  const set = (change: Partial<EntryDraft>) => (setTouched(true), setDraft((d) => ({ ...d, ...change })));
  const [open, setOpen] = useState<Open>(null);
  const toggle = (row: Open) => () => setOpen(open === row ? null : row);
  // Kept apart from the days, so picking "Some days" and then Monday to Friday doesn't turn into "Weekdays" under your hands.
  const [kind, setKind] = useState<Repeat>(() => repeatKind(start.repeatDays));
  const [custom, setCustom] = useState<number[]>(() => (start.repeatDays.length ? start.repeatDays : [weekday(draftDay(start))]));
  const [step, setStep] = useState('');
  const [menu, setMenu] = useState<{ kind: 'where' | 'priority' | 'delete' | 'goal'; at: At } | null>(null);
  const [touched, setTouched] = useState(false);
  const titleRef = useAutoFocus<HTMLInputElement>();

  const isNew = isNewDraft(start);
  const onList = !!draft.listId;
  const close = () => ui.set({ editor: null });
  useEscape(() => (open ? setOpen(null) : close()));

  const save = () => {
    if (!draft.title.trim()) return;
    const typed = step.trim();
    const existing = start.source.kind === 'task' ? start.source.task : undefined;
    const task = saveDraft({ ...draft, repeatDays: repeatDaysFor(kind, custom), steps: typed ? [...draft.steps, { id: newId(), title: typed }] : draft.steps });
    // A repeating task goes straight into a folded routine, so say where it went.
    if (task && store.settings.groupRoutines && isRoutine(task) && !(existing && isRoutine(existing) && existing.timeOfDay === task.timeOfDay)) {
      const home = store.data.tasks.filter((t) => t.timeOfDay === task.timeOfDay && isRoutine(t) && !t.endDate);
      if (home.length > 1) ui.say(`It's in your ${ROUTINE_TITLE[task.timeOfDay].toLowerCase()} ✨`);
    }
    close();
  };

  const pickTime = (t: TimeOfDay) => set({ timeOfDay: t, startMinute: t === 'anytime' || draft.startMinute === undefined ? undefined : DEFAULT_START[t] });
  const setTime = (m: number | undefined) => set(m === undefined ? { startMinute: undefined } : { startMinute: m, timeOfDay: timeOfDayFromMinute(m) });
  const list = store.data.lists.find((l) => l.id === draft.listId);
  const goal = draft.goal === undefined ? (start.source.kind === 'new' ? undefined : store.goalOf(start.source.kind === 'task' ? start.source.task.id : start.source.item.id)) : draft.goal;
  const suggested = draft.goal === undefined && !goal ? store.suggestGoal(draft.title) : undefined;
  const minutes = onList ? draft.minutes : draftMinutes(draft);
  const badge = start.source.kind === 'item' && onList ? itemColor(start.source.item.id) : draft.color;
  const repeatValue = kind !== 'custom' ? REPEAT_LABEL[kind] : custom.length > 3 ? `${custom.length} days a week` : WEEK.filter((d) => custom.includes(d)).map(weekdayShortOf).join(', ');

  return (
    <div class="scrim" onMouseDown={(e) => !touched && e.target === e.currentTarget && close()}>
      <form class="dialog rise editor" noValidate onInput={() => setTouched(true)} onSubmit={(e) => (e.preventDefault(), save())} role="dialog" aria-modal="true" aria-label={isNew ? 'Add task' : 'Edit task'}>
        <SheetHead title={isNew ? 'Add task' : 'Edit task'} canSave={!!draft.title.trim()} onClose={close} />
        <div class="sbody">
          <div class="scard">
            <div class="titlerow">
              <input ref={titleRef} class="serif" placeholder="What's the task?" value={draft.title} aria-label="Title" onInput={(e) => setDraft((d) => withTitle(d, (e.target as HTMLInputElement).value))} />
              <button type="button" class="lookbtn" aria-label="Emoji and colour" title="Emoji and colour" aria-expanded={open === 'look'} onClick={toggle('look')}>
                <EmojiBadge emoji={draft.emoji} color={badge} size={44} />
                <i class={open === 'look' ? 'on' : ''}><IconEdit size={11} /></i>
              </button>
            </div>
            {open === 'look' && (
              <div class="choices">
                {!onList && (
                  <div class="colours">
                    {PASTEL_NAMES.map((n, i) => <button type="button" key={n} class={`swatch ${draft.color === i ? 'on' : ''}`} style={{ background: pastel(i) }} aria-label={n} title={n} aria-pressed={draft.color === i} onClick={() => set({ color: i })} />)}
                    <label class={`swatch any ${draft.color >= CUSTOM_COLOR ? 'on' : ''}`} style={draft.color >= CUSTOM_COLOR ? { background: hexOf(draft.color) } : undefined} title="Any colour">
                      <input type="color" aria-label="Any colour" value={hexOf(draft.color)} onInput={(e) => set({ color: customColor((e.target as HTMLInputElement).value) })} />
                    </label>
                  </div>
                )}
                <EmojiPicker value={draft.emoji} onPick={(emoji) => set({ emoji, emojiTouched: true })} />
              </div>
            )}
          </div>

          <div class="scard rows">
            {!wasRepeating(start) && <SheetRow menu title="Where" value={list?.name ?? 'My day'} onClick={(e) => setMenu({ kind: 'where', at: under(e, 'right') })} />}
            {onList ? (
              <SheetRow menu title="Priority" value={priorityName(draft.priority)} onClick={(e) => setMenu({ kind: 'priority', at: under(e, 'right') })} />
            ) : (
              <>
                {(kind === 'once' || !wasRepeating(start)) && (
                  <SheetRow title={kind === 'once' ? 'Day' : 'Starts'} icon={<IconPlan size={14} />} value={shortTitle(dateFromKey(draft.day))} open={open === 'day'} onClick={toggle('day')}>
                    <Calendar value={draft.day} onPick={(day) => set({ day })} />
                  </SheetRow>
                )}
                <SheetRow title="Time" icon={draft.startMinute === undefined ? <TodIcon tod={draft.timeOfDay} size={13} /> : <IconClock size={14} />} value={draft.startMinute === undefined ? TIME_LABEL[draft.timeOfDay] : timeString(draft.startMinute)} open={open === 'time'} onClick={toggle('time')}>
                  <div class="row">
                    {TIMES_OF_DAY.map((t) => <button type="button" key={t} class={`chip ${draft.timeOfDay === t ? 'on' : ''}`} aria-pressed={draft.timeOfDay === t} onClick={() => pickTime(t)}>{TIME_LABEL[t]}</button>)}
                  </div>
                  <div class="fine">
                    <span>Start at an exact time</span>
                    {draft.startMinute !== undefined && (
                      <input class="field" type="time" value={toTime(draft.startMinute)} aria-label="Start time" onInput={(e) => {
                        const m = fromTime((e.target as HTMLInputElement).value);
                        if (m !== undefined) setTime(m);
                      }} />
                    )}
                    <button type="button" role="switch" aria-checked={draft.startMinute !== undefined} class={`toggle ${draft.startMinute !== undefined ? 'on' : ''}`} aria-label="Start at an exact time" onClick={() => setTime(draft.startMinute === undefined ? DEFAULT_START[draft.timeOfDay] : undefined)} />
                  </div>
                  {draft.startMinute !== undefined && (
                    <div class="fine">
                      <span>Start the focus timer by itself</span>
                      <button type="button" role="switch" aria-checked={draft.autoStart} class={`toggle ${draft.autoStart ? 'on' : ''}`} aria-label="Start the focus timer by itself" onClick={() => set({ autoStart: !draft.autoStart })} />
                    </div>
                  )}
                </SheetRow>
              </>
            )}
            <SheetRow title="Duration" icon={<IconClock size={14} />} value={minutes === undefined ? 'Any' : duration(minutes)} open={open === 'duration'} onClick={toggle('duration')}>
              <div class="row">
                {onList && <button type="button" class={`chip ${minutes === undefined ? 'on' : ''}`} onClick={() => set({ minutes: undefined })}>Any</button>}
                {DURATIONS.map((m) => <button type="button" key={m} class={`chip ${minutes === m ? 'on' : ''}`} aria-pressed={minutes === m} onClick={() => set({ minutes: m })}>{duration(m)}</button>)}
              </div>
              {minutes !== undefined && (
                <label class="fine">
                  <span>Fine-tune</span>
                  <input class="field" type="number" min={1} max={600} step={5} value={minutes} aria-label="Minutes" onInput={(e) => {
                    const m = Math.trunc(Number((e.target as HTMLInputElement).value));
                    if (m >= 1) set({ minutes: Math.min(600, m) });
                  }} />
                  <span class="muted" style={{ flex: 'none' }}>minutes</span>
                </label>
              )}
            </SheetRow>
            {!onList && (
              <SheetRow title="Repeat" icon={<IconRepeat size={14} />} value={repeatValue} open={open === 'repeat'} onClick={toggle('repeat')}>
                <div class="row">
                  {(Object.keys(REPEAT_LABEL) as Repeat[]).map((k) => <button type="button" key={k} class={`chip ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => (setTouched(true), setKind(k))}>{REPEAT_LABEL[k]}</button>)}
                </div>
                {kind === 'custom' && (
                  <div class="weekdays">
                    {WEEK.map((d) => (
                      <button type="button" key={d} class={custom.includes(d) ? 'on' : ''} aria-pressed={custom.includes(d)}
                        onClick={() => {
                          const next = custom.includes(d) ? custom.filter((x) => x !== d) : [...custom, d];
                          if (next.length) (setTouched(true), setCustom(next));
                        }}>{weekdayShortOf(d)}</button>
                    ))}
                  </div>
                )}
              </SheetRow>
            )}
            <SheetRow menu title="Goal" icon={<IconFlag size={14} />} value={goalName(goal) ?? 'None'} onClick={(e) => setMenu({ kind: 'goal', at: under(e, 'right') })} />
            {suggested && <div class="suggest"><button type="button" class="btn rounded" onClick={() => set({ goal: suggested })}>For {goalName(suggested)}?</button></div>}
          </div>

          <div class="scard pad">
            <div class="stephead"><span>Tiny steps</span></div>
            <StepsField steps={draft.steps} draft={step} onSteps={(steps) => set({ steps })} onDraft={setStep} />
            <BreakItDown title={draft.title} minutes={draft.minutes} steps={draft.steps}
              onAdd={(steps) => (setTouched(true), setDraft((d) => ({ ...d, steps: [...d.steps, ...steps] })))}
              onUndo={(ids) => setDraft((d) => ({ ...d, steps: d.steps.filter((s) => !ids.has(s.id)) }))} />
          </div>
          <div class="scard pad"><TagsField tags={draft.tags} onTags={(tags) => set({ tags })} /></div>
          <textarea class="scard notesfield" rows={3} placeholder="Anything to remember?" value={draft.notes} aria-label="Notes" onInput={(e) => set({ notes: (e.target as HTMLTextAreaElement).value })} />
          {!isNew && <button type="button" class="scard deletebtn" onClick={(e) => setMenu({ kind: 'delete', at: { ...under(e), x: e.clientX || under(e).x } })}>Delete task</button>}
        </div>
      </form>
      {menu?.kind === 'where' && (
        <Menu at={menu.at} onClose={() => setMenu(null)}>
          <button role="menuitemradio" aria-checked={!onList} onClick={() => (setMenu(null), setOpen(null), set({ listId: undefined }))}><IconPlan size={14} /><span style={{ flex: 1 }}>My day</span>{!onList && <IconCheck size={13} />}</button>
          <hr />
          {store.data.lists.map((l) => (
            <button key={l.id} role="menuitemradio" aria-checked={draft.listId === l.id} onClick={() => (setMenu(null), setOpen(null), set({ listId: l.id }))}><span>{l.emoji}</span><span style={{ flex: 1 }}>{l.name}</span>{draft.listId === l.id && <IconCheck size={13} />}</button>
          ))}
        </Menu>
      )}
      {menu?.kind === 'goal' && <GoalMenu at={menu.at} value={goal} onPick={(g) => set({ goal: g })} onClose={() => setMenu(null)} />}
      {menu?.kind === 'priority' && <PriorityMenu at={menu.at} value={draft.priority} onPick={(priority) => set({ priority })} onClose={() => setMenu(null)} />}
      {menu?.kind === 'delete' && start.source.kind === 'task' && <DeleteMenu task={start.source.task} dayOnly={start.day} at={menu.at} onClose={() => setMenu(null)} onDeleted={close} />}
      {menu?.kind === 'delete' && start.source.kind === 'item' && (
        <Menu at={menu.at} onClose={() => setMenu(null)} head="Delete this task?">
          <button role="menuitem" class="danger" onClick={() => {
            if (start.source.kind === 'item') store.deleteItem(start.source.item.id, start.source.listId);
            close();
          }}>Delete</button>
        </Menu>
      )}
    </div>
  );
}

export function PriorityMenu({ at, value, onPick, onClose }: { at: At; value: Priority; onPick: (p: Priority) => void; onClose: () => void }) {
  return (
    <Menu at={at} onClose={onClose}>
      {PRIORITIES.map((p) => (
        <button role="menuitemradio" aria-checked={value === p} key={p} onClick={() => (onClose(), onPick(p))}>
          <span class={`prio-${p}`} style={{ width: 10, height: 10, borderRadius: 5, boxShadow: 'inset 0 0 0 1px rgba(var(--fg-rgb),.3)' }} />
          <span style={{ flex: 1 }}>{priorityName(p)}</span>
          {value === p && <IconCheck size={13} />}
        </button>
      ))}
    </Menu>
  );
}
