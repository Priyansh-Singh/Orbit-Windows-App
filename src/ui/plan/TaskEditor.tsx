// New task and Edit task.
import { useState } from 'preact/hooks';
import { EMOJI_CHOICES, guessEmoji, guessMinutes } from '../../model/catalog';
import { dateFromKey, dayKey, duration, weekday, weekdayShortOf } from '../../model/day';
import { isRoutine, ROUTINE_TITLE } from '../../model/routines';
import { store } from '../../model/store';
import { DEFAULT_START, isoNow, newId, TIME_LABEL, TIMES_OF_DAY, timeOfDayFromMinute, type PlanTask, type Subtask, type TimeOfDay } from '../../model/types';
import { PASTEL_NAMES, pastel } from '../art';
import { IconPlus, IconX, TodIcon } from '../icons';
import { ui, useAutoFocus, useEscape, type EditorRequest } from '../state';

const DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const WEEK = [2, 3, 4, 5, 6, 7, 1];

type Repeat = 'once' | 'daily' | 'weekdays' | 'weekends' | 'custom';
const REPEAT_LABEL: Record<Repeat, string> = { once: 'Once', daily: 'Every day', weekdays: 'Weekdays', weekends: 'Weekends', custom: 'Some days' };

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

export function TaskEditor({ request }: { request: EditorRequest }) {
  const existing = request.task && (store.task(request.task.id) ?? request.task);
  const day = request.day ?? dayKey(new Date());
  const [title, setTitle] = useState(existing?.title ?? request.title ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? '✨');
  const [emojiTouched, setEmojiTouched] = useState(!!existing);
  const [minutesTouched, setMinutesTouched] = useState(!!existing);
  const [color, setColor] = useState(existing?.color ?? Math.floor(Math.random() * 10));
  const [minutes, setMinutes] = useState(existing?.minutes ?? 15);
  const [tod, setTod] = useState<TimeOfDay>(existing?.timeOfDay ?? request.timeOfDay ?? (request.startMinute !== undefined ? timeOfDayFromMinute(request.startMinute) : 'anytime'));
  const [start, setStart] = useState<number | undefined>(existing ? existing.startMinute : request.startMinute);
  // Kept apart from the days, so picking "Some days" and then Monday to Friday doesn't turn into "Weekdays" under your hands.
  const [kind, setKind] = useState<Repeat>(() => repeatKind(existing?.repeatDays ?? []));
  const [custom, setCustom] = useState<number[]>(() => (existing?.repeatDays.length ? existing.repeatDays : [weekday(dateFromKey(day))]));
  // A routine that becomes a one-off lands on the day you opened it from, not on the day the routine began.
  const [date, setDate] = useState(existing?.date ?? day);
  const [subtasks, setSubtasks] = useState<Subtask[]>(existing?.subtasks ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [newStep, setNewStep] = useState('');
  const [picking, setPicking] = useState(false);
  const titleRef = useAutoFocus<HTMLInputElement>();
  const [touched, setTouched] = useState(false);

  const close = () => ui.set({ editor: null });
  useEscape(() => (picking ? setPicking(false) : close()));

  const onTitle = (v: string) => {
    setTitle(v);
    if (!emojiTouched) setEmoji(guessEmoji(v));
    if (!minutesTouched) setMinutes(guessMinutes(v));
  };

  const setTimeOfDay = (t: TimeOfDay) => {
    setTod(t);
    if (t === 'anytime') setStart(undefined);
    else if (start !== undefined && timeOfDayFromMinute(start) !== t) setStart(DEFAULT_START[t]);
  };

  const setTime = (m: number) => {
    setStart(m);
    setTod(timeOfDayFromMinute(m));
  };

  const addStep = () => {
    const t = newStep.trim();
    if (!t) return;
    setSubtasks([...subtasks, { id: newId(), title: t }]);
    setNewStep('');
  };

  const save = () => {
    const name = title.trim();
    if (!name) return;
    const steps = newStep.trim() ? [...subtasks, { id: newId(), title: newStep.trim() }] : subtasks;
    const base: PlanTask = existing ? structuredClone(existing) : {
      id: newId(), title: name, emoji, color, minutes, timeOfDay: tod, repeatDays: [], startDate: date, excludedDates: [], notes: '', subtasks: [], createdAt: isoNow(),
    };
    const repeatDays = repeatDaysFor(kind, custom);
    const task: PlanTask = { ...base, title: name, emoji, color, minutes, timeOfDay: tod, repeatDays, notes: notes.trim(), subtasks: steps.filter((s) => s.title.trim()) };
    if (start !== undefined) {
      task.startMinute = start;
      task.timeOfDay = timeOfDayFromMinute(start);
    } else delete task.startMinute;
    if (repeatDays.length) {
      delete task.date;
      if (!existing || !existing.repeatDays.length) task.startDate = date;
    } else {
      task.date = date;
      task.startDate = date;
      delete task.endDate;
    }
    if (existing) store.updateTask(task);
    else store.addTask(task);
    // A repeating task goes straight into a folded routine, so say where it went.
    if (store.settings.groupRoutines && isRoutine(task) && !(existing && isRoutine(existing) && existing.timeOfDay === task.timeOfDay)) {
      const home = store.data.tasks.filter((t) => t.timeOfDay === task.timeOfDay && isRoutine(t) && !t.endDate);
      if (home.length > 1) ui.say(`It's in your ${ROUTINE_TITLE[task.timeOfDay].toLowerCase()} ✨`);
    }
    close();
  };

  return (
    <div class="scrim" onMouseDown={(e) => !touched && e.target === e.currentTarget && close()}>
      <form class="dialog rise" noValidate style={{ width: 'min(600px, calc(100vw - 48px))' }} onInput={() => setTouched(true)} onSubmit={(e) => (e.preventDefault(), save())} aria-label={existing ? 'Edit task' : 'New task'}>
        <div class="dhead">
          <h2>{existing ? 'Edit task' : 'New task'}</h2>
          <button type="button" class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button>
        </div>
        <div class="dbody">
          <div class="row" style={{ flexWrap: 'nowrap' }}>
            <button type="button" class="emojiwell" style={{ background: pastel(color) }} aria-label="Choose emoji" onClick={() => setPicking(!picking)}><span>{emoji}</span></button>
            <input ref={titleRef} class="field" style={{ flex: 1, height: 40, fontSize: 15 }} placeholder="What do you want to do?" value={title} onInput={(e) => onTitle((e.target as HTMLInputElement).value)} aria-label="Title" />
          </div>
          {picking && (
            <div class="emojigrid">
              {EMOJI_CHOICES.map((e) => (
                <button type="button" key={e} class={e === emoji ? 'on' : ''} onClick={() => (setEmoji(e), setEmojiTouched(true), setPicking(false))}>{e}</button>
              ))}
            </div>
          )}
          <div>
            <div class="label">Colour</div>
            <div class="row">
              {PASTEL_NAMES.map((n, i) => (
                <button type="button" key={n} class={`swatch ${color === i ? 'on' : ''}`} style={{ background: pastel(i) }} aria-label={n} aria-pressed={color === i} onClick={() => setColor(i)} />
              ))}
            </div>
          </div>
          <div>
            <div class="label">When</div>
            <div class="row">
              {TIMES_OF_DAY.map((t) => (
                <button type="button" key={t} class={`pill pick tod-${t} ${tod === t ? 'on' : 'dim'}`} aria-pressed={tod === t} onClick={() => setTimeOfDay(t)}>
                  <TodIcon tod={t} size={12} />{TIME_LABEL[t]}
                </button>
              ))}
              {start === undefined ? (
                <button type="button" class="btn link" onClick={() => (setTouched(true), setTime(DEFAULT_START[tod]))}>Set a start time</button>
              ) : (
                <span class="row" style={{ gap: 4 }}>
                  <input class="field" type="time" style={{ width: 120 }} value={toTime(start)} aria-label="Start time"
                    onInput={(e) => {
                      const m = fromTime((e.target as HTMLInputElement).value);
                      if (m !== undefined) setTime(m);
                    }} />
                  <button type="button" class="iconbtn" aria-label="No set time" onClick={() => setStart(undefined)}><IconX size={12} /></button>
                </span>
              )}
            </div>
          </div>
          <div>
            <div class="label">How long</div>
            <div class="row">
              {DURATIONS.map((m) => (
                <button type="button" key={m} class={`chip ${minutes === m ? 'on' : ''}`} onClick={() => (setMinutes(m), setMinutesTouched(true))}>{duration(m)}</button>
              ))}
              <label class={`finetune ${DURATIONS.includes(minutes) ? '' : 'on'}`}>
                <input type="number" min={1} max={600} step={5} value={minutes} aria-label="Minutes" onInput={(e) => {
                  const m = Math.trunc(Number((e.target as HTMLInputElement).value));
                  if (m >= 1) (setMinutes(Math.min(600, m)), setMinutesTouched(true));
                }} />
                min
              </label>
            </div>
          </div>
          <div>
            <div class="label">Repeat</div>
            <div class="row">
              <div class="seg">
                {(Object.keys(REPEAT_LABEL) as Repeat[]).map((k) => (
                  <button type="button" key={k} class={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => (setTouched(true), setKind(k))}>{REPEAT_LABEL[k]}</button>
                ))}
              </div>
              {kind === 'once' && <input class="field" type="date" value={date} aria-label="Day" onInput={(e) => (e.target as HTMLInputElement).value && setDate((e.target as HTMLInputElement).value)} />}
            </div>
            {kind === 'custom' && (
              <div class="row" style={{ marginTop: 8 }}>
                {WEEK.map((d) => (
                  <button type="button" key={d} class={`chip ${custom.includes(d) ? 'on' : ''}`} style={{ width: 46, padding: 0 }} aria-pressed={custom.includes(d)}
                    onClick={() => {
                      const next = custom.includes(d) ? custom.filter((x) => x !== d) : [...custom, d];
                      if (next.length) setCustom(next);
                    }}>{weekdayShortOf(d)}</button>
                ))}
              </div>
            )}
          </div>
          <div>
            <div class="label">Tiny steps</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {subtasks.map((s, i) => (
                <div key={s.id} class="row" style={{ flexWrap: 'nowrap' }}>
                  <input class="field" style={{ flex: 1 }} value={s.title} aria-label={`Step ${i + 1}`}
                    onInput={(e) => setSubtasks(subtasks.map((x) => (x.id === s.id ? { ...x, title: (e.target as HTMLInputElement).value } : x)))} />
                  <button type="button" class="iconbtn" aria-label="Remove step" onClick={() => setSubtasks(subtasks.filter((x) => x.id !== s.id))}><IconX size={12} /></button>
                </div>
              ))}
              <div class="row" style={{ flexWrap: 'nowrap' }}>
                <input class="field" style={{ flex: 1 }} placeholder="Add a step" value={newStep} aria-label="New step"
                  onInput={(e) => setNewStep((e.target as HTMLInputElement).value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addStep();
                    }
                  }} />
                <button type="button" class="iconbtn" aria-label="Add step" onClick={addStep}><IconPlus size={13} /></button>
              </div>
            </div>
          </div>
          <div>
            <div class="label">Notes</div>
            <textarea class="field" style={{ width: '100%' }} rows={2} value={notes} onInput={(e) => setNotes((e.target as HTMLTextAreaElement).value)} aria-label="Notes" />
          </div>
        </div>
        <div class="dfoot">
          <button type="button" class="btn" onClick={close}>Cancel</button>
          <button type="submit" class="btn primary" disabled={!title.trim()}>{existing ? 'Save' : 'Add task'}</button>
        </div>
      </form>
    </div>
  );
}
