// The daily reflection (MoodSheet in JourneyView.swift): a mood, one thing that went okay, one thing for tomorrow.
// It's the side panel on Progress for today, and a dialog for any earlier day.
import { useEffect, useState } from 'preact/hooks';
import { dateFromKey, dayKey, isToday, monthName, weekdayLong } from '../model/day';
import { store } from '../model/store';
import { isoNow, MOOD_EMOJIS, MOOD_LABELS } from '../model/types';
import { IconSmile, IconX } from './icons';
import { Dialog } from './menu';
import { ui, useSubscribe } from './state';

function useReflection(key: string) {
  useSubscribe(store);
  const saved = store.mood(key);
  const [mood, setMood] = useState<number | undefined>(saved?.mood);
  const [well, setWell] = useState(saved?.wentWell ?? '');
  const [tomorrow, setTomorrow] = useState(saved?.tomorrow ?? '');
  useEffect(() => {
    // Pick up a reflection saved on another device.
    setMood(saved?.mood);
    setWell(saved?.wentWell ?? '');
    setTomorrow(saved?.tomorrow ?? '');
  }, [key, saved?.updatedAt]);
  const changed = mood !== undefined && (!saved || saved.mood !== mood || saved.wentWell !== well.trim() || saved.tomorrow !== tomorrow.trim());
  const typed = well.trim() !== (saved?.wentWell ?? '') || tomorrow.trim() !== (saved?.tomorrow ?? '');
  const save = () => {
    if (mood !== undefined) store.setMood({ mood, wentWell: well.trim(), tomorrow: tomorrow.trim(), updatedAt: isoNow() }, key);
  };
  return { mood, setMood, well, setWell, tomorrow, setTomorrow, changed, typed, save };
}

function Fields({ r, labels = false }: { r: ReturnType<typeof useReflection>; labels?: boolean }) {
  return (
    <>
      <div role="group" aria-label="Mood" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {MOOD_EMOJIS.map((e, i) => (
          <button key={e} type="button" class={`moodbtn ${r.mood === i ? 'on' : ''}`} style={{ height: labels ? 70 : 52, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }} aria-pressed={r.mood === i} aria-label={MOOD_LABELS[i]} onClick={() => r.setMood(i)}>
            <span style={{ display: 'inline-block', transform: `scale(${r.mood === i ? 1.15 : 1})`, transition: 'transform .25s cubic-bezier(.3,1.6,.5,1)' }}>{e}</span>
            {labels && <span style={{ fontSize: 10.5, fontWeight: 600, color: r.mood === i ? 'var(--fg)' : 'var(--text-3)' }}>{MOOD_LABELS[i]}</span>}
          </button>
        ))}
      </div>
      {!labels && <div style={{ fontSize: 12, fontWeight: 500, textAlign: 'center', color: '#d9d2fa', minHeight: 15 }}>{r.mood !== undefined ? MOOD_LABELS[r.mood] : ''}</div>}
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-2)' }}>
        One thing that went okay
        <textarea class="field" rows={3} style={{ resize: 'none' }} placeholder="Even tiny things count" value={r.well} onInput={(e) => r.setWell((e.target as HTMLTextAreaElement).value)} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-2)' }}>
        One thing for tomorrow
        <textarea class="field" rows={2} style={{ resize: 'none' }} placeholder="Keep it small" value={r.tomorrow} onInput={(e) => r.setTomorrow((e.target as HTMLTextAreaElement).value)} />
      </label>
    </>
  );
}

const longDate = (d: Date) => `${weekdayLong(d)} ${d.getDate()} ${monthName(d)}`;

export function ReflectionPanel() {
  const today = new Date();
  const r = useReflection(dayKey(today));
  const [justSaved, setJustSaved] = useState(false);
  const save = () => {
    r.save();
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  };
  return (
    <aside class="aside" aria-label="Daily reflection">
      <div class="asidehead">
        <span class="asideicon"><IconSmile size={16} /></span>
        <div style={{ flex: 1 }}>
          <h2>Daily reflection</h2>
          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{longDate(today)}</div>
        </div>
      </div>
      <Fields r={r} />
      <button class="btn accent big" disabled={!r.changed && !justSaved} onClick={save}>{justSaved ? 'Saved ✨' : 'Save reflection'}</button>
    </aside>
  );
}

export function ReflectionDialog({ day }: { day: string }) {
  const r = useReflection(day);
  const date = dateFromKey(day);
  const close = () => ui.set({ reflect: null });
  return (
    <Dialog label="Daily reflection" width="min(480px, calc(100vw - 48px))" guard={r.typed} onClose={close}>
      <div class="dbody" style={{ gap: 16, padding: '20px 22px 22px' }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <h2 class="serif" style={{ margin: 0, fontSize: 26 }}>{isToday(date) ? 'How are you, really?' : 'How was that day?'}</h2>
            <div class="muted" style={{ marginTop: 4, fontSize: 13 }}>{isToday(date) ? 'No right answers. Noticing is the win.' : longDate(date)}</div>
          </div>
          <button class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button>
        </div>
        <Fields r={r} labels />
        <button class="btn accent big" disabled={!r.changed} onClick={() => (r.save(), close(), ui.say('Saved ✨'))}>Save</button>
      </div>
    </Dialog>
  );
}
