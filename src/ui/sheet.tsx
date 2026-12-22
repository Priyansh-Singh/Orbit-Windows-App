// The parts Orbit's sheets are made of (Menus.swift): a header with round buttons, rounded cards,
// and rows with a value on the right that open their choices underneath.
import type { ComponentChildren, RefObject } from 'preact';
import { useState } from 'preact/hooks';
import { startVoiceTyping } from '../bridge';
import { addDays, dateFromKey, dayKey, duration, firstWeekday, fullTitle, isToday, monthName, startOfWeek, weekdayShortOf } from '../model/day';
import { newId, type Subtask } from '../model/types';
import { IconCheck, IconClock, IconLeft, IconPlus, IconRight, IconX } from './icons';
import { Menu, under, type At } from './menu';

export const DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

/** Close on the left, the title in the middle, save on the right. */
export function SheetHead({ title, canSave = true, onClose, onSave }: { title: string; canSave?: boolean; onClose: () => void; onSave?: () => void }) {
  return (
    <div class="shead">
      <button type="button" class="round" aria-label="Close" title="Close" onClick={onClose}><IconX size={16} /></button>
      <h2>{title}</h2>
      {/* In a form it submits, so Enter saves too. */}
      <button type={onSave ? 'button' : 'submit'} class="round save" aria-label="Save" title="Save" disabled={!canSave} onClick={onSave}><IconCheck size={17} /></button>
    </div>
  );
}

export function ValuePill({ icon, children, on = false }: { icon?: ComponentChildren; children: ComponentChildren; on?: boolean }) {
  return <span class={`vpill ${on ? 'on' : ''}`}>{icon}<span>{children}</span></span>;
}

/** A row with a name and a value. Clicking it opens its choices underneath, or calls `onClick`. */
export function SheetRow({ title, icon, value, open = false, menu = false, onClick, children }: {
  title: string;
  icon?: ComponentChildren;
  value: string;
  open?: boolean;
  menu?: boolean;
  onClick: (e: MouseEvent & { currentTarget: HTMLButtonElement }) => void;
  children?: ComponentChildren;
}) {
  return (
    <div class="menurow">
      <button type="button" aria-label={`${title}, ${value}`} aria-expanded={menu ? undefined : open} aria-haspopup={menu ? 'menu' : undefined} onClick={onClick}>
        <span>{title}</span>
        <ValuePill icon={icon} on={open}>{value}</ValuePill>
      </button>
      {open && <div class="choices">{children}</div>}
    </div>
  );
}

/** A month to pick a day from. */
export function Calendar({ value, onPick }: { value: string; onPick: (day: string) => void }) {
  const picked = dateFromKey(value);
  const [month, setMonth] = useState(new Date(picked.getFullYear(), picked.getMonth(), 1));
  const first = firstWeekday();
  const from = startOfWeek(month, first);
  const turn = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  // Six weeks always, so the sheet keeps its height from month to month.
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return (
    <div class="cal">
      <div class="calhead">
        <span class="serif">{monthName(month)} {month.getFullYear()}</span>
        <button type="button" class="iconbtn" aria-label="Previous month" onClick={() => turn(-1)}><IconLeft size={14} /></button>
        <button type="button" class="iconbtn" aria-label="Next month" onClick={() => turn(1)}><IconRight size={14} /></button>
      </div>
      <div class="caldays">
        {Array.from({ length: 7 }, (_, i) => <span key={i}>{weekdayShortOf(((first - 1 + i) % 7) + 1)}</span>)}
        {days.map((d) => {
          const key = dayKey(d);
          return (
            <button type="button" key={key} class={`${key === value ? 'on' : ''} ${isToday(d) ? 'today' : ''} ${d.getMonth() === month.getMonth() ? '' : 'other'}`} aria-label={fullTitle(d)} aria-pressed={key === value} onClick={() => onPick(key)}>
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const STEP_MINUTES = [1, 2, 3, 5, 10, 15, 20, 30];

/** How long a step gets on the timer. */
function StepTime({ step, onMinutes }: { step: Subtask; onMinutes: (m: number | undefined) => void }) {
  const [at, setAt] = useState<At | null>(null);
  const pick = (m?: number) => () => (setAt(null), onMinutes(m));
  return (
    <>
      <button type="button" class={`steptime ${step.minutes ? 'on' : ''}`} aria-haspopup="menu" title="How long this step takes" aria-label={step.minutes ? `${step.minutes} minutes for ${step.title}` : `Time ${step.title}`} onClick={(e) => setAt(under(e, 'right'))}>
        <IconClock size={12} />{step.minutes ? duration(step.minutes) : ''}
      </button>
      {at && (
        <Menu at={at} onClose={() => setAt(null)} head="How long does this step take?">
          <button type="button" role="menuitemradio" aria-checked={!step.minutes} onClick={pick()}>No timer</button>
          {STEP_MINUTES.map((m) => <button type="button" key={m} role="menuitemradio" aria-checked={step.minutes === m} onClick={pick(m)}>{m} min{step.minutes === m && <IconCheck size={13} />}</button>)}
        </Menu>
      )}
    </>
  );
}

export const withMinutes = (s: Subtask, minutes?: number): Subtask => (minutes ? { ...s, minutes } : { id: s.id, title: s.title });

/** The steps of a task while it's being written: each can be changed or removed, and one more can be typed. */
export function StepsField({ steps, draft, onSteps, onDraft }: { steps: Subtask[]; draft: string; onSteps: (steps: Subtask[]) => void; onDraft: (text: string) => void }) {
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    onSteps([...steps, { id: newId(), title }]);
    onDraft('');
  };
  return (
    <div class="stepbox">
      {steps.map((s, i) => (
        <div key={s.id} class="stepedit">
          <i />
          <input value={s.title} aria-label={`Step ${i + 1}`} onInput={(e) => onSteps(steps.map((x) => (x.id === s.id ? { ...x, title: (e.target as HTMLInputElement).value } : x)))} />
          <StepTime step={s} onMinutes={(m) => onSteps(steps.map((x) => (x.id === s.id ? withMinutes(x, m) : x)))} />
          <button type="button" class="iconbtn" aria-label={`Remove ${s.title}`} title="Remove" onClick={() => onSteps(steps.filter((x) => x.id !== s.id))}><IconX size={12} /></button>
        </div>
      ))}
      <StepInput value={draft} placeholder="Add a tiny step" onInput={onDraft} onAdd={add} />
    </div>
  );
}

export function StepInput({ value, placeholder, onInput, onAdd }: { value: string; placeholder: string; onInput: (text: string) => void; onAdd: () => void }) {
  return (
    <div class="stepnew">
      <IconPlus size={13} />
      <input value={value} placeholder={placeholder} aria-label="Add a tiny step" onInput={(e) => onInput((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          // Not the form's Enter: that would save the whole page.
          e.preventDefault();
          onAdd();
        }} />
      {value.trim() && <button type="button" class="btn link" onClick={onAdd}>Add</button>}
    </div>
  );
}

/** Windows voice typing writes into the field as you talk, the way the iPhone's Speak button does. */
export function useSpeak(field: RefObject<HTMLElement>): [speak: () => void, error: string] {
  const [error, setError] = useState('');
  const speak = async () => {
    setError('');
    field.current?.focus();
    try {
      await startVoiceTyping();
    } catch (e) {
      setError(typeof e === 'string' ? e : 'Press Windows + H to speak instead of typing.');
    }
  };
  return [() => void speak(), error];
}
