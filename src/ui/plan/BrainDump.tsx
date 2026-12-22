// Brain dump: type everything on your mind, Orbit turns it into tasks (the iPhone's planner).
import { useMemo, useState } from 'preact/hooks';
import { startVoiceTyping } from '../../bridge';
import { addDays, dayKey, duration, timeString, weekdayLong } from '../../model/day';
import { parseBrainDump, PLANNER_MODES, type ParsedTask, type PlannerMode } from '../../model/brainDump';
import { store } from '../../model/store';
import { isoNow, newId, TIME_LABEL, type PlanTask } from '../../model/types';
import { Check, EmojiBadge, PlannerOrb } from '../art';
import { IconMic, IconX } from '../icons';
import { ui, useAutoFocus, useEscape } from '../state';

const SHORT: Record<PlannerMode, string> = { organize: 'Organize', prioritize: 'Prioritize', planDay: 'Plan my day' };

function meta(t: ParsedTask): string {
  const day = t.dayOffset === 0 ? 'Today' : t.dayOffset === 1 ? 'Tomorrow' : weekdayLong(addDays(new Date(), t.dayOffset));
  return [day, t.startMinute !== undefined ? timeString(t.startMinute) : TIME_LABEL[t.timeOfDay], duration(t.minutes)].join(' · ');
}

export function BrainDump() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<PlannerMode>('planDay');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [voiceError, setVoiceError] = useState('');
  const area = useAutoFocus<HTMLTextAreaElement>();
  const results = useMemo(() => parseBrainDump(text, mode, new Date()), [text, mode]);
  const chosen = results.filter((r) => !excluded.has(r.title.toLowerCase()));
  const close = () => ui.set({ brainDump: false });

  useEscape(close);

  /** Windows voice typing writes into the box as you talk, the way the iPhone's Speak button does. */
  const speak = async () => {
    setVoiceError('');
    area.current?.focus();
    try {
      await startVoiceTyping();
    } catch (e) {
      setVoiceError(typeof e === 'string' ? e : 'Press Windows + H to speak instead of typing.');
    }
  };

  const toggle = (t: ParsedTask) => {
    const k = t.title.toLowerCase();
    const next = new Set(excluded);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setExcluded(next);
  };

  const addToPlan = () => {
    const tasks = chosen.map((p, i) => {
      const day = dayKey(addDays(new Date(), p.dayOffset));
      const task = {
        id: newId(), title: p.title, emoji: p.emoji, color: (i * 3 + [...p.title].length) % 10, minutes: p.minutes, timeOfDay: p.timeOfDay,
        repeatDays: [], date: day, startDate: day, excludedDates: [], notes: '', subtasks: [], createdAt: isoNow(),
      } as PlanTask;
      if (p.startMinute !== undefined) task.startMinute = p.startMinute;
      return task;
    });
    store.addTasks(tasks);
    ui.say(`Added ${tasks.length} to your plan ✨`);
    // Show the first day something was added to.
    const first = chosen.reduce((a, b) => Math.min(a, b.dayOffset), 6);
    ui.set({ brainDump: false, screen: 'plan', planMode: 'day', cursor: addDays(new Date(), first) });
  };

  const addToList = () => {
    const list = store.defaultList;
    if (!list) return;
    for (const p of chosen) store.addItem(p.title, p.priority, list.id, p.emoji);
    ui.say(`Saved ${chosen.length} to ${list.name} ✨`);
    close();
  };

  const prompt = PLANNER_MODES.find((m) => m.id === mode)!.prompt;

  return (
    <div class="scrim" onMouseDown={(e) => !text.trim() && e.target === e.currentTarget && close()}>
      <div class="dialog rise" style={{ width: 'min(820px, calc(100vw - 48px))' }} role="dialog" aria-label="Brain dump">
        <div class="dhead">
          <PlannerOrb size={22} />
          <h2>Brain dump</h2>
          <button class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button>
        </div>
        <div class="dbody" style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
          <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div class="seg" style={{ alignSelf: 'flex-start' }}>
              {PLANNER_MODES.map((m) => (
                <button key={m.id} class={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>{m.emoji} {SHORT[m.id]}</button>
              ))}
            </div>
            <textarea ref={area} class="field" style={{ flex: 1, minHeight: 260, fontSize: 13.5 }} placeholder={prompt} value={text}
              onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
              onKeyDown={(e) => e.ctrlKey && e.key === 'Enter' && chosen.length && addToPlan()} aria-label="Everything on your mind" />
            <div class="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <button class="btn" title="Windows voice typing (Windows + H)" onClick={() => void speak()}><IconMic size={14} />Speak</button>
              <span class={voiceError ? 'error' : 'muted'} style={{ fontSize: 12, lineHeight: 1.45 }}>{voiceError || 'Messy is fine. Try: "call mom, laundry tonight, finish report asap, gym at 6pm"'}</span>
            </div>
          </div>
          <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, maxHeight: 360, overflowY: 'auto' }}>
            <div class="row" style={{ justifyContent: 'space-between', height: 28 }}>
              <span class="cap">Tasks</span>
              {results.length > 0 && <span class="count">{chosen.length}</span>}
            </div>
            {!results.length && <div class="muted" style={{ fontSize: 13, lineHeight: 1.5, padding: '8px 2px' }}>Tell me everything you need to do. I'll turn it into a plan.</div>}
            {results.map((t, i) => {
              const on = !excluded.has(t.title.toLowerCase());
              return (
                <button key={t.key} class={`task ${on ? '' : 'off'}`} style={{ minHeight: 46 }} onClick={() => toggle(t)} aria-pressed={on}>
                  <EmojiBadge emoji={t.emoji} color={(i * 3 + [...t.title].length) % 10} muted={!on} />
                  <span class="tt"><b>{t.title}</b><small>{meta(t)}</small></span>
                  {(t.priority === 'high' || t.priority === 'low') && <span class={`todpill prio-${t.priority}`} style={{ height: 20, padding: '0 8px' }}>{t.priority}</span>}
                  <Check state={on ? 'done' : undefined} />
                </button>
              );
            })}
          </div>
        </div>
        <div class="dfoot">
          <button class="btn" disabled={!chosen.length} onClick={addToList}>Add to {store.defaultList?.name ?? 'To-do'}</button>
          <button class="btn primary" disabled={!chosen.length} onClick={addToPlan}>{chosen.length ? `Add ${chosen.length} to my plan` : 'Add to my plan'}</button>
        </div>
      </div>
    </div>
  );
}
