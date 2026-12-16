// New task and Edit task.
import { useEffect, useRef, useState } from 'preact/hooks';
import { EMOJI_CHOICES, guessEmoji, guessMinutes } from '../../model/catalog';
import { dateFromKey, dayKey, weekday, weekdayShortOf } from '../../model/day';
import { store } from '../../model/store';
import { DEFAULT_START, isoNow, newId, TIME_LABEL, TIMES_OF_DAY, timeOfDayFromMinute, type PlanTask, type Subtask, type TimeOfDay } from '../../model/types';
import { PASTEL_NAMES, pastel } from '../art';
import { IconPlus, IconX, TodIcon } from '../icons';
import { ui, type EditorRequest } from '../state';

const DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const WEEK = [2, 3, 4, 5, 6, 7, 1];

type Repeat = 'once' | 'daily' | 'weekdays' | 'custom';

function repeatKind(days: number[]): Repeat {
  if (!days.length) return 'once';
  if (days.length === 7) return 'daily';
  if (days.length === 5 && [2, 3, 4, 5, 6].every((d) => days.includes(d))) return 'weekdays';
  return 'custom';
}

const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const fromTime = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : undefined;
};

export function TaskEditor({ request }: { request: EditorRequest }) {
  const existing = request.task;
  const day = request.day ?? dayKey(new Date());
  const [title, setTitle] = useState(existing?.title ?? request.title ?? '');
  const [emoji, setEmoji] = useState(existing?.emoji ?? '✨');
  const [emojiTouched, setEmojiTouched] = useState(!!existing);
  const [minutesTouched, setMinutesTouched] = useState(!!existing);
  const [color, setColor] = useState(existing?.color ?? Math.floor(Math.random() * 10));
  const [minutes, setMinutes] = useState(existing?.minutes ?? 15);
  const [tod, setTod] = useState<TimeOfDay>(existing?.timeOfDay ?? request.timeOfDay ?? (request.startMinute !== undefined ? timeOfDayFromMinute(request.startMinute) : 'anytime'));
  const [start, setStart] = useState<number | undefined>(existing ? existing.startMinute : request.startMinute);
  const [repeat, setRepeat] = useState<number[]>(existing?.repeatDays ?? []);
  const [date, setDate] = useState(existing?.date ?? existing?.startDate ?? day);
  const [subtasks, setSubtasks] = useState<Subtask[]>(existing?.subtasks ?? []);
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [newStep, setNewStep] = useState('');
  const [picking, setPicking] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const close = () => ui.set({ editor: null });
  const kind = repeatKind(repeat);

  const onTitle = (v: string) => {
    setTitle(v);
    if (!emojiTouched) setEmoji(guessEmoji(v));
    if (!minutesTouched) setMinutes(guessMinutes(v));
  };

  const setKind = (k: Repeat) => {
    if (k === 'once') setRepeat([]);
    else if (k === 'daily') setRepeat([1, 2, 3, 4, 5, 6, 7]);
    else if (k === 'weekdays') setRepeat([2, 3, 4, 5, 6]);
    else setRepeat(repeat.length && repeat.length < 7 ? repeat : [weekday(dateFromKey(date))]);
  };

  const setTimeOfDay = (t: TimeOfDay) => {
    setTod(t);
    if (t === 'anytime') setStart(undefined);
    else if (start !== undefined && timeOfDayFromMinute(start) !== t) setStart(DEFAULT_START[t]);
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
    const task: PlanTask = { ...base, title: name, emoji, color, minutes, timeOfDay: tod, repeatDays: [...repeat].sort((a, b) => a - b), notes: notes.trim(), subtasks: steps };
    if (start !== undefined) task.startMinute = start;
    else delete task.startMinute;
    if (repeat.length) {
      delete task.date;
      if (!existing || !existing.repeatDays.length) task.startDate = date;
    } else {
      task.date = date;
      task.startDate = date;
      delete task.endDate;
    }
    if (existing) store.updateTask(task);
    else store.addTask(task);
    close();
  };

  return (
    <div class="scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <form class="dialog rise" style={{ width: 'min(600px, calc(100vw - 48px))' }} onSubmit={(e) => (e.preventDefault(), save())} aria-label={existing ? 'Edit task' : 'New task'}>
        <div class="dhead">
          <h2>{existing ? 'Edit task' : 'New task'}</h2>
          <button type="button" class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button>
        </div>
        <div class="dbody">
          <div class="row" style={{ flexWrap: 'nowrap' }}>
            <button type="button" class="btn" style={{ width: 44, height: 40, fontSize: 20, padding: 0, background: pastel(color, 0.22), borderColor: pastel(color, 0.45) }} aria-label="Choose emoji" onClick={() => setPicking(!picking)}>{emoji}</button>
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
                <button type="button" key={t} class={`chip ${tod === t ? 'on' : ''}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} onClick={() => setTimeOfDay(t)}>
                  <TodIcon tod={t} />{TIME_LABEL[t]}
                </button>
              ))}
              {tod !== 'anytime' && (
                start === undefined ? (
                  <button type="button" class="btn link" onClick={() => setStart(DEFAULT_START[tod])}>Set a time</button>
                ) : (
                  <span class="row" style={{ gap: 4 }}>
                    <input class="field" type="time" style={{ width: 120 }} value={toTime(start)} aria-label="Start time" step={300}
                      onInput={(e) => {
                        const m = fromTime((e.target as HTMLInputElement).value);
                        if (m === undefined) return;
                        setStart(m);
                        setTod(timeOfDayFromMinute(m));
                      }} />
                    <button type="button" class="iconbtn" aria-label="No set time" onClick={() => setStart(undefined)}><IconX size={12} /></button>
                  </span>
                )
              )}
            </div>
          </div>
          <div>
            <div class="label">How long</div>
            <div class="row">
              {DURATIONS.map((m) => (
                <button type="button" key={m} class={`chip ${minutes === m ? 'on' : ''}`} onClick={() => (setMinutes(m), setMinutesTouched(true))}>{m < 60 ? `${m}m` : `${m / 60}h`}</button>
              ))}
              {!DURATIONS.includes(minutes) && <span class="chip on" style={{ display: 'inline-flex', alignItems: 'center' }}>{minutes}m</span>}
            </div>
          </div>
          <div>
            <div class="label">Repeat</div>
            <div class="row">
              <div class="seg">
                {(['once', 'daily', 'weekdays', 'custom'] as Repeat[]).map((k) => (
                  <button type="button" key={k} class={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{{ once: 'Once', daily: 'Every day', weekdays: 'Weekdays', custom: 'Some days' }[k]}</button>
                ))}
              </div>
              {kind === 'once' && <input class="field" type="date" value={date} aria-label="Day" onInput={(e) => (e.target as HTMLInputElement).value && setDate((e.target as HTMLInputElement).value)} />}
            </div>
            {kind === 'custom' && (
              <div class="row" style={{ marginTop: 8 }}>
                {WEEK.map((d) => (
                  <button type="button" key={d} class={`chip ${repeat.includes(d) ? 'on' : ''}`} style={{ width: 46, padding: 0 }}
                    onClick={() => {
                      const next = repeat.includes(d) ? repeat.filter((x) => x !== d) : [...repeat, d];
                      setRepeat(next.length ? next : repeat);
                    }}>{weekdayShortOf(d)}</button>
                ))}
              </div>
            )}
          </div>
          <div>
            <div class="label">Steps</div>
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
