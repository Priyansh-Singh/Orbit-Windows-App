// Claude's suggestions, shown in the side panel only while some are waiting.
import { dayKey, duration, timeString } from '../model/day';
import { store } from '../model/store';
import { taskFromProposal, type Proposal } from '../sync/proposals';
import { IconCheck, IconClaude, IconX } from './icons';
import { ui } from './state';

export function ClaudePanel({ proposals }: { proposals: Proposal[] }) {
  const today = dayKey(new Date());
  const add = (p: Proposal, ids: string[]) => {
    const tasks = p.tasks.filter((t) => ids.includes(t.id)).map((t, i) => taskFromProposal(t, today, (i * 3 + [...t.title].length) % 10));
    store.decideProposal(p.id, tasks, []);
    ui.say(tasks.length === 1 ? `Added ${tasks[0].title}` : `Added ${tasks.length} tasks`);
  };
  const dismiss = (p: Proposal, ids: string[]) => store.decideProposal(p.id, [], ids);
  return (
    <aside class="aside" aria-label="From Claude">
      <div class="asidehead">
        <span class="asideicon"><IconClaude size={16} /></span>
        <h2>From Claude</h2>
      </div>
      {proposals.map((p) => (
        <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {p.source && <div class="cap" style={{ textTransform: 'none', letterSpacing: 0, fontSize: 12, color: 'var(--text-3)' }}>{p.source}</div>}
          {p.tasks.map((t) => {
            const flag = p.flags.find((f) => f.taskId === t.id);
            const when = [t.day && t.day !== today ? t.day : 'Today', t.startMinute !== undefined ? timeString(t.startMinute) : '', duration(t.minutes)].filter(Boolean).join(' · ');
            return (
              <div key={t.id} class="stat" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px' }}>
                <span style={{ fontSize: 16 }}>{t.emoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 1 }}>{when}</div>
                  {flag && <div style={{ fontSize: 11, color: 'var(--error)', marginTop: 3 }}>{flag.reason}</div>}
                </div>
                <button class="iconbtn" aria-label={`Add ${t.title}`} onClick={() => add(p, [t.id])}><IconCheck size={14} /></button>
                <button class="iconbtn" aria-label={`Dismiss ${t.title}`} onClick={() => dismiss(p, [t.id])}><IconX size={13} /></button>
              </div>
            );
          })}
          {p.tasks.length > 1 && (
            <div class="row">
              <button class="btn primary" style={{ flex: 1 }} onClick={() => add(p, p.tasks.map((t) => t.id))}>Add all</button>
              <button class="btn" onClick={() => dismiss(p, p.tasks.map((t) => t.id))}>Not now</button>
            </div>
          )}
        </div>
      ))}
    </aside>
  );
}
