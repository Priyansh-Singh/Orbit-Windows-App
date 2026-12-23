// Settings > Calendars: the calendars whose events show in the plan, by the private address each one gives out.
import { useState } from 'preact/hooks';
import { calendars, type CalendarSource } from '../calendars';
import { pastel } from './art';
import { IconCalendar, IconPlus, IconRefresh, IconTrash } from './icons';
import { useSubscribe } from './state';

const HOW: { name: string; steps: string[]; note?: string }[] = [
  { name: 'Google', steps: ['Open calendar.google.com, then Settings.', 'Pick your calendar on the left, then Integrate calendar.', 'Copy "Secret address in iCal format".'], note: "A work or school account may not have one: that's up to whoever runs it." },
  { name: 'Outlook', steps: ['Open outlook.com, then Settings › Calendar › Shared calendars.', 'Under Publish a calendar, pick it and "Can view all details", then Publish.', 'Copy the ICS link.'] },
  { name: 'iCloud', steps: ['Open icloud.com/calendar and click the person icon next to the calendar.', 'Turn on Public Calendar.', 'Copy the link.'], note: 'Your iPhone shows iCloud calendars in Orbit without this.' },
];

function AddCalendar({ onDone }: { onDone: () => void }) {
  const [address, setAddress] = useState('');
  const [name, setName] = useState('');
  const [how, setHow] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const add = async () => {
    if (busy || !address.trim()) return;
    setBusy(true);
    setProblem('');
    try {
      await calendars.add(address, name);
      onDone();
    } catch (e) {
      setProblem((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div class="srow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12, padding: 14 }}>
      <div class="row"><b style={{ flex: 1 }}>Where's the address?</b>
        <div class="seg">{HOW.map((h, i) => <button key={h.name} class={i === how ? 'on' : ''} aria-pressed={i === how} onClick={() => setHow(i)}>{h.name}</button>)}</div>
      </div>
      <ol class="how">{HOW[how].steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {HOW[how].note && <div class="hintline">{HOW[how].note}</div>}
      <div class="row" style={{ flexWrap: 'nowrap' }}>
        <input class="field" style={{ flex: 2, minWidth: 0 }} value={address} placeholder="https://… or webcal://…" aria-label="Calendar address" spellcheck={false} autocomplete="off"
          onInput={(e) => setAddress((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && void add()} />
        <input class="field" style={{ flex: 1, minWidth: 0 }} value={name} placeholder="Name (optional)" aria-label="Calendar name" onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && void add()} />
      </div>
      <div class="hintline">Anyone who has this address can read that calendar, so keep it to yourself. Orbit keeps it on this PC only, and never changes your calendar.</div>
      {problem && <div class="error" role="alert">{problem}</div>}
      <div class="row" style={{ justifyContent: 'flex-end' }}>
        <button class="btn" onClick={onDone}>Cancel</button>
        <button class="btn primary" disabled={busy || !address.trim()} onClick={() => void add()}>{busy ? 'Opening it…' : 'Add calendar'}</button>
      </div>
    </div>
  );
}

const when = (s: CalendarSource) => {
  if (!s.fetchedAt) return 'Not read yet';
  const minutes = Math.round((Date.now() - s.fetchedAt) / 60_000);
  return minutes < 1 ? 'Up to date' : minutes < 60 ? `Read ${minutes} min ago` : `Read ${new Date(s.fetchedAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`;
};

export function CalendarGroup() {
  useSubscribe(calendars);
  const [adding, setAdding] = useState(false);
  return (
    <div class="sgroup">
      <h3>Calendars</h3>
      {calendars.sources.map((s) => (
        <div class="srow" key={s.id}>
          <span class="caldot" style={{ background: pastel(s.color) }} />
          <div class="sl"><b>{s.name}</b><small style={calendars.problems.has(s.id) ? { color: 'var(--error)' } : undefined}>{calendars.problems.get(s.id) ?? (s.on ? when(s) : 'Hidden')}</small></div>
          <button class="iconbtn" aria-label={`Remove ${s.name}`} title="Remove" onClick={() => calendars.remove(s.id)}><IconTrash size={14} /></button>
          <button class={`toggle ${s.on ? 'on' : ''}`} role="switch" aria-checked={s.on} aria-label={`Show ${s.name}`} onClick={() => (calendars.update(s.id, { on: !s.on }), !s.on && void calendars.refresh())} />
        </div>
      ))}
      {adding ? (
        <AddCalendar onDone={() => setAdding(false)} />
      ) : (
        <div class="srow">
          <IconCalendar size={18} />
          <div class="sl"><b>{calendars.sources.length ? 'Add another calendar' : 'See your calendars in the plan'}</b><small>Google, Outlook, iCloud, or any calendar with an iCal address. They refresh every 15 minutes.</small></div>
          {calendars.sources.some((s) => s.on) && <button class="btn" disabled={calendars.busy} onClick={() => void calendars.refresh()}><IconRefresh size={13} />Refresh</button>}
          <button class={`btn ${calendars.sources.length ? '' : 'primary'}`} aria-label="Add a calendar" onClick={() => setAdding(true)}><IconPlus size={13} />Add</button>
        </div>
      )}
    </div>
  );
}
